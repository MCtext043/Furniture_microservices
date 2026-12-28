"""Production CRM: orders, warehouse stock, procurement shortages."""

from __future__ import annotations

from functools import wraps
from typing import Callable, TypeVar

from datetime import date, datetime, timezone
from pathlib import PurePosixPath

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session, joinedload

from common.jwt_auth import (
    AuthContext,
    get_auth_context,
    ensure_can_delete,
    ensure_catalog_writer,
    ensure_crm_dicts_writer,
    ensure_crm_order_delete,
    ensure_crm_order_writer,
    ensure_order_files_writer,
    ensure_crm_status,
    ensure_superadmin,
)

from .db import get_session
from .order_email import enqueue_order_email
from .stage_reminders import lead_days, normalize_stage_workdays, moscow_date
from common.ru_workdays import add_working_days
from .crm_admin_fields import (
    CRM_DICT_FIELDS,
    DEFAULT_FIELD_OPTIONS,
    slugify_field_key,
)
from .models import (
    CrmCustomField,
    CrmFieldOption,
    CrmMaterial,
    CrmOrderMaterial,
    CrmOrderPhoto,
    CrmOrderProcurement,
    CrmOrderReceipt,
    CrmProductionOrder,
    CrmStageReminder,
    CrmStockMovement,
    CrmWarehouseStock,
    ShopSettings,
)
from .schemas import (
    CrmCustomFieldCreate,
    CrmFieldDictionaryOut,
    CrmFieldOptionCreate,
    CrmFieldOptionOut,
    CrmFieldOptionUpdate,
    CrmMaterialCreate,
    CrmMaterialOut,
    CrmMaterialUpdate,
    CrmOrderCreate,
    CrmOrderMaterialLine,
    CrmOrderOut,
    CrmOrderPhotoCreate,
    CrmOrderPhotoOut,
    CrmOrderMediaOut,
    CrmOrderProcurementOut,
    CrmOrderReceiptCreate,
    CrmOrderReceiptOut,
    CrmOrderStatusUpdate,
    CrmOrderUpdate,
    CrmProcurementLine,
    CrmProcurementLineUpdateIn,
    CrmSubmitProjectIn,
    CrmPurchaseCreate,
    CrmStockAdjustIn,
    CrmStockMovementOut,
    CrmWarehouseStockOut,
    CrmWarehouseStockUpdate,
    CrmOrderMaterialLineIn,
    StageAlertSettings,
)

# Materials are written off once an order reaches the technologist and stays in production.
ISSUE_STATUSES = frozenset({
    "технолог",
    "распил-фасады-фурнитура",
    "доставлено",
    "собрано",
    "готово",
    "готова",
})

CRM_DONE_STATUSES = frozenset({"готово", "готова"})
CRM_ESTIMATING_STATUSES = frozenset({"на просчет"})
CRM_DECLINED_STATUSES = frozenset({"отказались дорого", "хотят заказать позже", "отказались без причины"})
CRM_ORDER_FOLDERS = frozenset({"active", "estimating", "declined", "archive"})

from common.staff_access import ensure_crm_access, restrict_order_output

router = APIRouter(prefix="/crm", tags=["crm"], dependencies=[Depends(ensure_crm_access)])

CRM_MIGRATION_HINT = (
    "Таблицы CRM не созданы. Выполните миграции: "
    "docker compose run --rm migrate (или полный деплой без -Fast)."
)

F = TypeVar("F", bound=Callable)


def crm_db_guard(func: F) -> F:
    @wraps(func)
    def wrapper(*args, **kwargs):
        session = kwargs.get("session")
        try:
            return func(*args, **kwargs)
        except (ProgrammingError, OperationalError) as exc:
            if session is not None:
                session.rollback()
            raise HTTPException(status_code=503, detail=CRM_MIGRATION_HINT) from exc

    return wrapper  # type: ignore[return-value]


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _get_or_create_material(
    session: Session,
    *,
    material_id: int | None = None,
    name: str | None = None,
    unit: str | None = None,
) -> CrmMaterial:
    if material_id:
        material = session.get(CrmMaterial, material_id)
        if not material:
            raise HTTPException(status_code=404, detail=f"Материал {material_id} не найден")
        return material
    clean_name = (name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Укажите материал")
    material = session.scalar(select(CrmMaterial).where(CrmMaterial.name == clean_name))
    if material:
        return material
    material = CrmMaterial(name=clean_name, unit=unit or "шт", purchase_price_rub=0)
    session.add(material)
    session.flush()
    session.add(CrmWarehouseStock(material_id=material.id, quantity=0))
    return material


def _order_material_lines(session: Session, order_id: int) -> list[CrmOrderMaterial]:
    return list(
        session.scalars(
            select(CrmOrderMaterial)
            .options(joinedload(CrmOrderMaterial.material))
            .where(CrmOrderMaterial.order_id == order_id)
        ).unique()
    )


def _stock_map(session: Session) -> dict[int, float]:
    rows = session.scalars(select(CrmWarehouseStock)).all()
    return {row.material_id: float(row.quantity) for row in rows}


def _stock_row(session: Session, material_id: int) -> CrmWarehouseStock:
    row = session.get(CrmWarehouseStock, material_id)
    if row:
        return row
    for pending in session.new:
        if isinstance(pending, CrmWarehouseStock) and pending.material_id == material_id:
            return pending
    row = CrmWarehouseStock(material_id=material_id, quantity=0)
    session.add(row)
    session.flush()
    return row


def _post_movement(
    session: Session,
    material_id: int,
    delta: float,
    kind: str,
    *,
    order_id: int | None = None,
    note: str = "",
) -> None:
    if abs(delta) < 1e-9:
        return
    row = _stock_row(session, material_id)
    row.quantity = float(row.quantity) + float(delta)
    session.add(
        CrmStockMovement(
            material_id=material_id,
            delta=delta,
            quantity_after=float(row.quantity),
            kind=kind,
            order_id=order_id,
            note=(note or "")[:255],
            created_at=datetime.now(timezone.utc),
        )
    )


def _sync_order_issue(session: Session, order: CrmProductionOrder) -> None:
    """Match warehouse write-off to the order's material cost. Idempotent via issued_qty."""
    active = (order.status or "") in ISSUE_STATUSES
    for line in _order_material_lines(session, order.id):
        target = float(line.required_qty) if active else 0.0
        issued = float(line.issued_qty or 0)
        diff = target - issued
        if abs(diff) < 1e-9:
            continue
        _post_movement(
            session,
            line.material_id,
            -diff,
            "consume",
            order_id=order.id,
            note=f"Заказ #{order.id}: {order.title}",
        )
        line.issued_qty = target


def _release_order_issue(session: Session, order: CrmProductionOrder) -> None:
    for line in _order_material_lines(session, order.id):
        issued = float(line.issued_qty or 0)
        if abs(issued) < 1e-9:
            continue
        _post_movement(
            session,
            line.material_id,
            issued,
            "consume",
            order_id=order.id,
            note=f"Возврат заказа #{order.id}",
        )
        line.issued_qty = 0
    session.flush()


def _warehouse_out(row: CrmWarehouseStock) -> CrmWarehouseStockOut:
    return CrmWarehouseStockOut(
        material_id=row.material_id,
        material_name=row.material.name,
        unit=row.material.unit,
        quantity=float(row.quantity),
        purchase_price_rub=float(row.material.purchase_price_rub or 0),
    )


def _procurement_lines(required: float, stock: float) -> tuple[float, float, float]:
    in_stock = stock
    to_buy = max(0.0, required - stock)
    return required, in_stock, to_buy



ADMIN_ORDER_FIELDS = (
    "customer_full_name",
    "signature_date",
    "delivery_date",
    "price_admin",
    "price_assembler",
    "advance_paid",
    "balance_due",
    "email",
    "phone",
    "install_address",
    "color_corpus",
    "color_facade_1",
    "color_facade_2",
    "color_facade_3",
    "visible_parts",
    "guides",
    "hinges",
    "mirror",
    "countertop",
    "apron",
    "gola_profile",
    "plinth",
    "false_panel",
    "light_inset",
    "light_overlay",
    "euro_cut",
    "cutlery_tray",
    "vent_grille",
    "handles",
)


def _parse_date(value: str | None) -> date | None:
    if value is None or value == "":
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Некорректная дата: {value}") from exc


def _date_iso(value: date | None) -> str | None:
    return value.isoformat() if value is not None else None


def _money(value) -> float | None:
    return float(value) if value is not None else None


def _recompute_balance(order: CrmProductionOrder) -> None:
    if order.price_admin is None:
        return
    advance = float(order.advance_paid or 0)
    order.balance_due = float(order.price_admin) - advance


def _apply_admin_fields(order: CrmProductionOrder, data: dict) -> None:
    for key in ADMIN_ORDER_FIELDS:
        if key not in data:
            continue
        value = data[key]
        if key in {"signature_date", "delivery_date"}:
            setattr(order, key, _parse_date(value))
        else:
            setattr(order, key, value)
    if "price_admin" in data or "advance_paid" in data:
        if order.balance_due is None or "balance_due" not in data:
            _recompute_balance(order)


def _admin_fields_from_order(order: CrmProductionOrder) -> dict:
    return {
        "customer_full_name": order.customer_full_name or "",
        "signature_date": _date_iso(order.signature_date),
        "delivery_date": _date_iso(order.delivery_date),
        "price_admin": _money(order.price_admin),
        "price_assembler": _money(order.price_assembler),
        "advance_paid": _money(order.advance_paid),
        "balance_due": _money(order.balance_due),
        "email": order.email or "",
        "phone": order.phone or "",
        "install_address": order.install_address or "",
        "color_corpus": order.color_corpus or "",
        "color_facade_1": order.color_facade_1 or "",
        "color_facade_2": order.color_facade_2 or "",
        "color_facade_3": order.color_facade_3 or "",
        "visible_parts": order.visible_parts or "",
        "guides": order.guides or "",
        "hinges": order.hinges or "",
        "mirror": order.mirror or "",
        "countertop": order.countertop or "",
        "apron": order.apron or "",
        "gola_profile": order.gola_profile or "",
        "plinth": order.plinth or "",
        "false_panel": order.false_panel or "",
        "light_inset": order.light_inset or "",
        "light_overlay": order.light_overlay or "",
        "euro_cut": order.euro_cut or "",
        "cutlery_tray": order.cutlery_tray or "",
        "vent_grille": order.vent_grille or "",
        "handles": order.handles or "",
    }


def _ensure_default_field_options(session: Session) -> None:
    existing = session.scalar(select(CrmFieldOption.id).limit(1))
    if existing is not None:
        return
    for field_key, values in DEFAULT_FIELD_OPTIONS.items():
        for idx, value in enumerate(values):
            session.add(
                CrmFieldOption(field_key=field_key, value=value, sort_order=idx, is_active=True)
            )
    session.flush()

def _order_out(
    session: Session,
    order: CrmProductionOrder,
    *,
    calendar_kind: str | None = None,
    calendar_stage: str | None = None,
) -> CrmOrderOut:
    lines = _order_material_lines(session, order.id)
    return CrmOrderOut(
        id=order.id,
        title=order.title,
        customer=order.customer,
        status=order.status,
        notes=order.notes,
        planner_project_id=order.planner_project_id,
        user_id=order.user_id,
        price_standard=float(order.price_standard) if order.price_standard is not None else None,
        price_comfort=float(order.price_comfort) if order.price_comfort is not None else None,
        price_premium=float(order.price_premium) if order.price_premium is not None else None,
        selected_tier=order.selected_tier or "standard",
        materials=[
            CrmOrderMaterialLine(
                material_id=line.material_id,
                material_name=line.material.name,
                unit=line.material.unit,
                required_qty=float(line.required_qty),
                issued_qty=float(line.issued_qty or 0),
            )
            for line in lines
        ],
        created_at=_iso(order.created_at),
        status_changed_at=_iso(order.status_changed_at),
        calendar_kind=calendar_kind,
        calendar_stage=calendar_stage,
        stage_workdays={key: int(value) for key, value in (order.stage_workdays or {}).items()},
        custom_fields={key: str(value) for key, value in (order.custom_fields or {}).items() if value},
        **_admin_fields_from_order(order),
    )


def _normalize_custom_fields(session: Session, raw: dict | None) -> dict[str, str]:
    if not raw:
        return {}
    known = set(
        session.scalars(select(CrmCustomField.field_key).where(CrmCustomField.is_active.is_(True)))
    )
    cleaned: dict[str, str] = {}
    for key, value in raw.items():
        if key in CRM_DICT_FIELDS:
            raise HTTPException(status_code=400, detail="Встроенное поле заполняется отдельно")
        if key not in known:
            raise HTTPException(status_code=400, detail=f"Неизвестное поле: {key}")
        text = str(value or "").strip()
        if not text:
            continue
        if len(text) > 120:
            raise HTTPException(status_code=400, detail="Значение поля длиннее 120 символов")
        cleaned[key] = text
    return cleaned


def _line_value(line, key: str, default=None):
    if isinstance(line, dict):
        return line.get(key, default)
    return getattr(line, key, default)


def _add_order_lines(session: Session, order_id: int, materials: list) -> None:
    for line in materials:
        material = _get_or_create_material(
            session,
            material_id=_line_value(line, "material_id"),
            name=_line_value(line, "material_name"),
            unit=_line_value(line, "unit"),
        )
        session.add(
            CrmOrderMaterial(
                order_id=order_id,
                material_id=material.id,
                required_qty=_line_value(line, "required_qty"),
            )
        )


@router.get("/materials", response_model=list[CrmMaterialOut])
@crm_db_guard
def list_materials(session: Session = Depends(get_session)) -> list[CrmMaterial]:
    return list(session.scalars(select(CrmMaterial).order_by(CrmMaterial.name)))


@router.post("/materials", response_model=CrmMaterialOut, status_code=201, dependencies=[Depends(ensure_crm_order_writer)])
@crm_db_guard
def create_material(payload: CrmMaterialCreate, session: Session = Depends(get_session)) -> CrmMaterial:
    existing = session.scalar(select(CrmMaterial).where(CrmMaterial.name == payload.name))
    if existing:
        raise HTTPException(status_code=409, detail="Такой материал уже есть")
    material = CrmMaterial(**payload.model_dump())
    session.add(material)
    session.flush()
    session.add(CrmWarehouseStock(material_id=material.id, quantity=0))
    session.commit()
    session.refresh(material)
    return material


@router.patch("/materials/{material_id}", response_model=CrmMaterialOut, dependencies=[Depends(ensure_crm_order_writer)])
@crm_db_guard
def update_material(
    material_id: int,
    payload: CrmMaterialUpdate,
    session: Session = Depends(get_session),
) -> CrmMaterial:
    material = session.get(CrmMaterial, material_id)
    if not material:
        raise HTTPException(status_code=404, detail="Материал не найден")
    if payload.name is not None:
        material.name = payload.name
    if payload.unit is not None:
        material.unit = payload.unit
    if payload.purchase_price_rub is not None:
        material.purchase_price_rub = payload.purchase_price_rub
    session.commit()
    session.refresh(material)
    return material


@router.delete("/materials/{material_id}", dependencies=[Depends(ensure_crm_order_writer)])
@crm_db_guard
def delete_material(material_id: int, session: Session = Depends(get_session)) -> dict[str, str]:
    material = session.get(CrmMaterial, material_id)
    if not material:
        raise HTTPException(status_code=404, detail="Материал не найден")
    used = session.scalar(select(CrmOrderMaterial.id).where(CrmOrderMaterial.material_id == material_id).limit(1))
    if used:
        raise HTTPException(status_code=409, detail="Материал указан в заказах и не может быть удалён")
    session.execute(delete(CrmStockMovement).where(CrmStockMovement.material_id == material_id))
    stock = session.get(CrmWarehouseStock, material_id)
    if stock:
        session.delete(stock)
    session.delete(material)
    session.commit()
    return {"status": "deleted"}


@router.get("/warehouse", response_model=list[CrmWarehouseStockOut])
@crm_db_guard
def list_warehouse(session: Session = Depends(get_session)) -> list[CrmWarehouseStockOut]:
    rows = session.scalars(
        select(CrmWarehouseStock).join(CrmMaterial).order_by(CrmMaterial.name)
    ).all()
    return [_warehouse_out(row) for row in rows]


@router.get("/warehouse/movements", response_model=list[CrmStockMovementOut])
@crm_db_guard
def list_stock_movements(session: Session = Depends(get_session)) -> list[CrmStockMovementOut]:
    rows = list(
        session.scalars(
            select(CrmStockMovement).order_by(CrmStockMovement.id.desc()).limit(40)
        )
    )
    result: list[CrmStockMovementOut] = []
    for row in rows:
        material = session.get(CrmMaterial, row.material_id)
        result.append(
            CrmStockMovementOut(
                id=row.id,
                material_id=row.material_id,
                material_name=material.name if material else "",
                unit=material.unit if material else "",
                delta=float(row.delta),
                quantity_after=float(row.quantity_after),
                kind=row.kind,
                order_id=row.order_id,
                note=row.note or "",
                created_at=_iso(row.created_at) or "",
            )
        )
    return result


@router.put("/warehouse/{material_id}", response_model=CrmWarehouseStockOut, dependencies=[Depends(ensure_crm_order_writer)])
@crm_db_guard
def update_warehouse_stock(
    material_id: int,
    payload: CrmWarehouseStockUpdate,
    session: Session = Depends(get_session),
) -> CrmWarehouseStockOut:
    material = session.get(CrmMaterial, material_id)
    if not material:
        raise HTTPException(status_code=404, detail="Материал не найден")
    row = _stock_row(session, material_id)
    delta = float(payload.quantity) - float(row.quantity)
    _post_movement(session, material_id, delta, "adjust", note="Ручная установка остатка")
    session.commit()
    session.refresh(row)
    return _warehouse_out(row)


@router.post(
    "/warehouse/{material_id}/adjust",
    response_model=CrmWarehouseStockOut,
    dependencies=[Depends(ensure_order_files_writer)],
)
@crm_db_guard
def adjust_warehouse_stock(
    material_id: int,
    payload: CrmStockAdjustIn,
    session: Session = Depends(get_session),
) -> CrmWarehouseStockOut:
    material = session.get(CrmMaterial, material_id)
    if not material:
        raise HTTPException(status_code=404, detail="Материал не найден")
    if abs(payload.delta) < 1e-9:
        raise HTTPException(status_code=400, detail="Укажите количество, отличное от нуля")
    _post_movement(session, material_id, payload.delta, "adjust", note=payload.note or "Ручная корректировка")
    session.commit()
    row = _stock_row(session, material_id)
    return _warehouse_out(row)


@router.post(
    "/warehouse/purchases",
    response_model=list[CrmWarehouseStockOut],
    dependencies=[Depends(ensure_order_files_writer)],
)
@crm_db_guard
def create_purchase(payload: CrmPurchaseCreate, session: Session = Depends(get_session)) -> list[CrmWarehouseStockOut]:
    touched: list[int] = []
    for line in payload.lines:
        material = _get_or_create_material(
            session,
            material_id=line.material_id,
            name=line.material_name,
            unit=line.unit,
        )
        if line.unit and not line.material_id:
            material.unit = line.unit
        if line.unit_price_rub is not None:
            material.purchase_price_rub = line.unit_price_rub
        note = payload.note.strip() or "Закупка"
        if line.material_name:
            note = f"{note}: {material.name}"
        _post_movement(session, material.id, line.quantity, "purchase", note=note)
        touched.append(material.id)
    session.commit()
    rows = session.scalars(
        select(CrmWarehouseStock).join(CrmMaterial).where(CrmWarehouseStock.material_id.in_(touched))
    ).all()
    return [_warehouse_out(row) for row in rows]


@router.post(
    "/warehouse/reconcile",
    response_model=list[CrmWarehouseStockOut],
    dependencies=[Depends(ensure_crm_order_writer)],
)
@crm_db_guard
def reconcile_warehouse(session: Session = Depends(get_session)) -> list[CrmWarehouseStockOut]:
    """Write off (or return) stock so it matches material cost of production orders."""
    orders = list(session.scalars(select(CrmProductionOrder)))
    for order in orders:
        _sync_order_issue(session, order)
    session.commit()
    return list_warehouse(session)


@router.get("/orders/dashboard")
@crm_db_guard
def crm_orders_dashboard(session: Session = Depends(get_session)) -> dict:
    orders = list(session.scalars(select(CrmProductionOrder)))
    by_status: dict[str, int] = {}
    by_tier: dict[str, int] = {}
    for order in orders:
        by_status[order.status] = by_status.get(order.status, 0) + 1
        tier = (order.selected_tier or "").strip()
        if tier:
            by_tier[tier] = by_tier.get(tier, 0) + 1
    declined = sum(order.status in CRM_DECLINED_STATUSES for order in orders)
    estimating = sum(order.status in CRM_ESTIMATING_STATUSES for order in orders)
    completed = sum(order.status in CRM_DONE_STATUSES for order in orders)
    return {
        "total": len(orders),
        "active": len(orders) - declined - estimating - completed,
        "estimating": estimating,
        "declined": declined,
        "completed": completed,
        "by_status": by_status,
        "by_tier": by_tier,
    }


@router.get("/orders", response_model=list[CrmOrderOut])
@crm_db_guard
def list_orders(
    search: str = Query(default="", max_length=180),
    status: str = Query(default="", max_length=32),
    tier: str = Query(default="", max_length=16),
    folder: str = Query(default="", max_length=16),
    session: Session = Depends(get_session),
    auth: AuthContext = Depends(get_auth_context),
) -> list[CrmOrderOut]:
    query = select(CrmProductionOrder)
    if folder and folder not in CRM_ORDER_FOLDERS:
        raise HTTPException(status_code=422, detail="Неизвестная папка заказов")
    if folder == "archive":
        query = query.where(CrmProductionOrder.status.in_(CRM_DONE_STATUSES))
    elif folder == "declined":
        query = query.where(CrmProductionOrder.status.in_(CRM_DECLINED_STATUSES))
    elif folder == "estimating":
        query = query.where(CrmProductionOrder.status.in_(CRM_ESTIMATING_STATUSES))
    elif folder == "active":
        query = query.where(
            ~CrmProductionOrder.status.in_(CRM_DONE_STATUSES | CRM_DECLINED_STATUSES | CRM_ESTIMATING_STATUSES)
        )
    if status:
        query = query.where(CrmProductionOrder.status == status)
    if tier:
        query = query.where(CrmProductionOrder.selected_tier == tier)
    search = search.strip()
    if search:
        pattern = f"%{search}%"
        query = query.where(or_(*[
            field.ilike(pattern)
            for field in (
                CrmProductionOrder.title,
                CrmProductionOrder.customer,
                CrmProductionOrder.customer_full_name,
                CrmProductionOrder.email,
                CrmProductionOrder.phone,
                CrmProductionOrder.install_address,
                CrmProductionOrder.notes,
            )
        ]))
    orders = list(session.scalars(query.order_by(CrmProductionOrder.id.desc())))
    return [restrict_order_output(_order_out(session, order), auth) for order in orders]


@router.get("/orders/user/{user_id}", response_model=list[CrmOrderOut])
@crm_db_guard
def list_user_orders(user_id: str, session: Session = Depends(get_session)) -> list[CrmOrderOut]:
    orders = list(
        session.scalars(
            select(CrmProductionOrder)
            .where(CrmProductionOrder.user_id == user_id)
            .order_by(CrmProductionOrder.id.desc())
        )
    )
    return [_order_out(session, order) for order in orders]


@router.delete("/orders/{order_id}", dependencies=[Depends(ensure_crm_order_delete)])
@crm_db_guard
def delete_order(
    order_id: int,
    session: Session = Depends(get_session),
) -> dict[str, str]:
    """Удалить один заказ CRM по ID."""
    # Проверяем, существует ли заказ
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    _release_order_issue(session, order)
    session.execute(
        CrmStockMovement.__table__.update()
        .where(CrmStockMovement.order_id == order_id)
        .values(order_id=None)
    )
    
    # Каскадное удаление связанных данных
    session.execute(delete(CrmOrderPhoto).where(CrmOrderPhoto.order_id == order_id))
    session.execute(delete(CrmOrderReceipt).where(CrmOrderReceipt.order_id == order_id))
    session.execute(delete(CrmOrderMaterial).where(CrmOrderMaterial.order_id == order_id))
    session.execute(delete(CrmOrderProcurement).where(CrmOrderProcurement.order_id == order_id))
    session.execute(delete(CrmStageReminder).where(CrmStageReminder.order_id == order_id))

    # Удаляем сам заказ
    session.delete(order)
    session.commit()
    
    return {"status": "deleted", "order_id": str(order_id)}



@router.get("/stage-alert-settings", response_model=StageAlertSettings)
@crm_db_guard
def get_stage_alert_settings(session: Session = Depends(get_session)) -> StageAlertSettings:
    return StageAlertSettings(lead_days=lead_days(session))


@router.put(
    "/stage-alert-settings",
    response_model=StageAlertSettings,
    dependencies=[Depends(ensure_superadmin)],
)
@crm_db_guard
def save_stage_alert_settings(
    payload: StageAlertSettings,
    session: Session = Depends(get_session),
) -> StageAlertSettings:
    row = session.scalar(select(ShopSettings).order_by(ShopSettings.id).limit(1))
    if row is None:
        row = ShopSettings(
            free_delivery_threshold=3000,
            delivery_price_per_km=45,
            warehouse_address="",
            stage_alert_lead_days=payload.lead_days,
        )
        session.add(row)
    else:
        row.stage_alert_lead_days = payload.lead_days
    session.commit()
    return StageAlertSettings(lead_days=int(row.stage_alert_lead_days))


@router.post("/orders", response_model=CrmOrderOut, status_code=201, dependencies=[Depends(ensure_crm_order_writer)])
@crm_db_guard
def create_order(payload: CrmOrderCreate, session: Session = Depends(get_session)) -> CrmOrderOut:
    order = CrmProductionOrder(
        title=payload.title,
        customer=payload.customer or payload.customer_full_name or "",
        status=payload.status,
        selected_tier=payload.selected_tier,
        notes=payload.notes,
    )
    _apply_admin_fields(order, payload.model_dump())
    order.stage_workdays = normalize_stage_workdays(payload.stage_workdays)
    order.custom_fields = _normalize_custom_fields(session, payload.custom_fields)
    if not order.customer and order.customer_full_name:
        order.customer = order.customer_full_name
    session.add(order)
    session.flush()
    if payload.materials:
        _add_order_lines(session, order.id, payload.materials)
    session.flush()
    _sync_order_issue(session, order)
    enqueue_order_email(session, _order_out(session, order), order.phone, order.email)
    session.commit()
    session.refresh(order)
    return _order_out(session, order)


@router.get("/orders/{order_id}", response_model=CrmOrderOut)
@crm_db_guard
def get_order(order_id: int, session: Session = Depends(get_session), auth: AuthContext = Depends(get_auth_context)) -> CrmOrderOut:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    return restrict_order_output(_order_out(session, order), auth)


@router.patch("/orders/{order_id}", response_model=CrmOrderOut, dependencies=[Depends(ensure_crm_order_writer)])
@crm_db_guard
def update_order(
    order_id: int,
    payload: CrmOrderUpdate,
    session: Session = Depends(get_session),
) -> CrmOrderOut:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    data = payload.model_dump(exclude_unset=True)
    materials = data.pop("materials", None)
    if "title" in data and data["title"] is not None:
        order.title = data["title"]
    if "customer" in data and data["customer"] is not None:
        order.customer = data["customer"]
    if "notes" in data and data["notes"] is not None:
        order.notes = data["notes"]
    if "status" in data and data["status"] is not None and data["status"] != order.status:
        order.status = data["status"]
        order.status_changed_at = datetime.now(timezone.utc)
    if "selected_tier" in data and data["selected_tier"] is not None:
        order.selected_tier = data["selected_tier"]
    if "custom_fields" in data:
        order.custom_fields = _normalize_custom_fields(session, data.pop("custom_fields"))
    if "stage_workdays" in data:
        order.stage_workdays = normalize_stage_workdays(data.pop("stage_workdays"))
        session.execute(
            delete(CrmStageReminder).where(
                CrmStageReminder.order_id == order.id,
                CrmStageReminder.sent_at.is_(None),
            )
        )
    _apply_admin_fields(order, data)
    if order.customer_full_name and not order.customer:
        order.customer = order.customer_full_name
    if materials is not None:
        _release_order_issue(session, order)
        session.execute(delete(CrmOrderMaterial).where(CrmOrderMaterial.order_id == order_id))
        if materials:
            _add_order_lines(session, order.id, materials)
        session.flush()
    _sync_order_issue(session, order)
    session.commit()
    session.refresh(order)
    return _order_out(session, order)


@router.post("/orders/submit-project", response_model=CrmOrderOut, status_code=201)
@crm_db_guard
def submit_project_order(payload: CrmSubmitProjectIn, session: Session = Depends(get_session)) -> CrmOrderOut:
    now = datetime.now(timezone.utc)
    material_lines = list(payload.materials)
    if not material_lines and payload.cutting is not None:
        material_lines = [
            CrmOrderMaterialLineIn(
                material_name="Лист ДСП 16мм",
                unit="лист",
                required_qty=payload.cutting.total_sheets,
            )
        ]
    if not material_lines:
        raise HTTPException(status_code=400, detail="Нельзя отправить проект без раскроя или списка материалов")
    order = CrmProductionOrder(
        title=payload.title,
        customer=payload.customer,
        status="черновой замер",
        notes=payload.notes,
        planner_project_id=payload.planner_project_id,
        user_id=payload.user_id,
        price_standard=payload.pricing.standard,
        price_comfort=payload.pricing.comfort,
        price_premium=payload.pricing.premium,
        selected_tier=payload.selected_tier,
        created_at=now,
        status_changed_at=now,
        phone=payload.customer_phone or "",
        email=payload.customer_email or "",
        customer_full_name=payload.customer or "",
    )
    session.add(order)
    session.flush()
    _add_order_lines(session, order.id, material_lines)
    session.flush()
    enqueue_order_email(session, _order_out(session, order), payload.customer_phone, payload.customer_email)
    session.commit()
    session.refresh(order)
    return _order_out(session, order)


@router.patch("/orders/{order_id}/status", response_model=CrmOrderOut, dependencies=[Depends(ensure_crm_status)])
@crm_db_guard
def update_order_status(
    order_id: int,
    payload: CrmOrderStatusUpdate,
    session: Session = Depends(get_session),
) -> CrmOrderOut:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    order.status = payload.status
    _sync_order_issue(session, order)
    order.status_changed_at = datetime.now(timezone.utc)
    session.commit()
    session.refresh(order)
    return _order_out(session, order)


@router.post(
    "/orders/{order_id}/media",
    response_model=CrmOrderMediaOut,
    status_code=201,
    dependencies=[Depends(ensure_crm_order_writer)],
)
@router.post(
    "/orders/{order_id}/photos",
    response_model=CrmOrderPhotoOut,
    status_code=201,
    dependencies=[Depends(ensure_crm_order_writer)],
)
@crm_db_guard
def add_order_photo(
    order_id: int,
    payload: CrmOrderPhotoCreate,
    session: Session = Depends(get_session),
) -> CrmOrderMediaOut:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    photo = CrmOrderPhoto(
        order_id=order_id,
        object_key=payload.object_key,
        caption=payload.caption,
        created_at=datetime.now(timezone.utc),
    )
    session.add(photo)
    session.commit()
    session.refresh(photo)
    return CrmOrderMediaOut(
        id=photo.id,
        order_id=photo.order_id,
        object_key=photo.object_key,
        caption=photo.caption,
        created_at=photo.created_at.isoformat(),
        media_type=_crm_media_type(photo.object_key),
    )


def _crm_media_type(object_key: str) -> str:
    video_extensions = {".mp4", ".webm", ".mov", ".m4v", ".3gp", ".ogv"}
    extension = PurePosixPath(object_key.split("?", 1)[0]).suffix.lower()
    return "video" if extension in video_extensions else "image"


@router.delete(
    "/orders/{order_id}/media/{photo_id}",
    dependencies=[Depends(ensure_crm_order_writer)],
)
@router.delete(
    "/orders/{order_id}/photos/{photo_id}",
    dependencies=[Depends(ensure_crm_order_writer)],
)
@crm_db_guard
def delete_order_photo(order_id: int, photo_id: int, session: Session = Depends(get_session)) -> dict[str, str]:
    photo = session.get(CrmOrderPhoto, photo_id)
    if not photo or photo.order_id != order_id:
        raise HTTPException(status_code=404, detail="Фото не найдено")
    session.delete(photo)
    session.commit()
    return {"status": "deleted", "photo_id": str(photo_id)}


@router.get("/orders/{order_id}/media", response_model=list[CrmOrderMediaOut])
@router.get("/orders/{order_id}/photos", response_model=list[CrmOrderMediaOut])
@crm_db_guard
def list_order_photos(order_id: int, session: Session = Depends(get_session)) -> list[CrmOrderMediaOut]:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    photos = list(
        session.scalars(
            select(CrmOrderPhoto).where(CrmOrderPhoto.order_id == order_id).order_by(CrmOrderPhoto.id)
        )
    )
    return [
        CrmOrderMediaOut(
            id=photo.id,
            order_id=photo.order_id,
            object_key=photo.object_key,
            caption=photo.caption,
            created_at=photo.created_at.isoformat(),
            media_type=_crm_media_type(photo.object_key),
        )
        for photo in photos
    ]


@router.post(
    "/orders/{order_id}/receipts",
    response_model=CrmOrderReceiptOut,
    status_code=201,
    dependencies=[Depends(ensure_crm_order_writer)],
)
@crm_db_guard
def add_order_receipt(
    order_id: int,
    payload: CrmOrderReceiptCreate,
    session: Session = Depends(get_session),
) -> CrmOrderReceiptOut:
    """Один админ фотографирует чек закупки; другой позже видит его в списке чеков заказа."""
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    receipt = CrmOrderReceipt(
        order_id=order_id,
        object_key=payload.object_key,
        note=payload.note,
        amount_rub=payload.amount_rub,
        uploaded_by=payload.uploaded_by,
        created_at=datetime.now(timezone.utc),
    )
    session.add(receipt)
    session.commit()
    session.refresh(receipt)
    return CrmOrderReceiptOut(
        id=receipt.id,
        order_id=receipt.order_id,
        object_key=receipt.object_key,
        note=receipt.note,
        amount_rub=float(receipt.amount_rub) if receipt.amount_rub is not None else None,
        uploaded_by=receipt.uploaded_by,
        created_at=receipt.created_at.isoformat(),
    )


@router.get("/orders/{order_id}/receipts", response_model=list[CrmOrderReceiptOut])
@crm_db_guard
def list_order_receipts(order_id: int, session: Session = Depends(get_session)) -> list[CrmOrderReceiptOut]:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    receipts = list(
        session.scalars(
            select(CrmOrderReceipt).where(CrmOrderReceipt.order_id == order_id).order_by(CrmOrderReceipt.id.desc())
        )
    )
    return [
        CrmOrderReceiptOut(
            id=receipt.id,
            order_id=receipt.order_id,
            object_key=receipt.object_key,
            note=receipt.note,
            amount_rub=float(receipt.amount_rub) if receipt.amount_rub is not None else None,
            uploaded_by=receipt.uploaded_by,
            created_at=receipt.created_at.isoformat(),
        )
        for receipt in receipts
    ]


@router.get("/orders/{order_id}/procurement", response_model=CrmOrderProcurementOut)
@crm_db_guard
def order_procurement(order_id: int, session: Session = Depends(get_session)) -> CrmOrderProcurementOut:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    overrides = list(
        session.scalars(select(CrmOrderProcurement).where(CrmOrderProcurement.order_id == order_id))
    )
    overrides_by_material = {row.material_id: row for row in overrides}
    stock = _stock_map(session)
    lines = _order_material_lines(session, order_id)
    procurement: list[CrmProcurementLine] = []
    procurement_sum = 0.0
    purchased_sum = 0.0
    for line in lines:
        required = float(line.required_qty)
        in_stock = stock.get(line.material_id, 0.0)
        _, _, to_buy_base = _procurement_lines(required, in_stock)
        override = overrides_by_material.get(line.material_id)
        to_buy = float(override.to_buy_qty) if (override and override.to_buy_qty is not None) else float(to_buy_base)
        unit_price = 0.0
        if override and override.unit_price_rub is not None:
            unit_price = float(override.unit_price_rub)
        else:
            unit_price = float(getattr(line.material, "purchase_price_rub", 0) or 0)
        purchased_qty = float(override.purchased_qty) if override else 0.0
        is_purchased = bool(override.is_purchased) if override else False
        purchased_qty_effective = max(0.0, purchased_qty)
        if is_purchased and purchased_qty_effective < to_buy:
            purchased_qty_effective = to_buy
        line_total = to_buy * unit_price
        purchased_total = purchased_qty_effective * unit_price
        overspend_qty = max(0.0, purchased_qty_effective - to_buy)
        overspend_rub = overspend_qty * unit_price
        procurement_sum += line_total
        purchased_sum += purchased_total
        procurement.append(
            CrmProcurementLine(
                material_id=line.material_id,
                material_name=line.material.name,
                unit=line.material.unit,
                required_qty=required,
                in_stock_qty=in_stock,
                to_buy_qty_base=float(to_buy_base),
                to_buy_qty=to_buy,
                unit_price_rub=unit_price,
                line_total_rub=line_total,
                purchased_qty=purchased_qty_effective,
                purchased_total_rub=purchased_total,
                overspend_qty=overspend_qty,
                overspend_rub=overspend_rub,
                is_purchased=is_purchased,
            )
        )
    progress = (purchased_sum / procurement_sum * 100.0) if procurement_sum > 0 else 0.0
    overspend_sum = sum(line.overspend_rub for line in procurement)
    return CrmOrderProcurementOut(
        order_id=order.id,
        title=order.title,
        customer=order.customer,
        status=order.status,
        lines=procurement,
        procurement_sum_rub=procurement_sum,
        purchased_sum_rub=purchased_sum,
        overspend_sum_rub=overspend_sum,
        progress_percent=progress,
    )


@router.put(
    "/orders/{order_id}/procurement",
    response_model=CrmOrderProcurementOut,
    dependencies=[Depends(ensure_crm_order_writer)],
)
@crm_db_guard
def update_order_procurement(
    order_id: int,
    payload: list[CrmProcurementLineUpdateIn],
    session: Session = Depends(get_session),
) -> CrmOrderProcurementOut:
    order = session.get(CrmProductionOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")

    existing = list(
        session.scalars(select(CrmOrderProcurement).where(CrmOrderProcurement.order_id == order_id))
    )
    by_material = {row.material_id: row for row in existing}

    for line in payload:
        material = None
        if line.material_id:
            material = session.get(CrmMaterial, line.material_id)
        if not material and line.material_name:
            material = session.scalar(select(CrmMaterial).where(CrmMaterial.name == line.material_name))
        if not material:
            if not line.material_name:
                raise HTTPException(status_code=400, detail="Укажите название материала")
            material = CrmMaterial(
                name=line.material_name,
                unit=line.unit or "шт",
                purchase_price_rub=line.unit_price_rub or 0,
            )
            session.add(material)
            session.flush()
            session.add(CrmWarehouseStock(material_id=material.id, quantity=0))
        if line.material_name and line.material_name != material.name:
            clash = session.scalar(select(CrmMaterial).where(CrmMaterial.name == line.material_name))
            if clash and clash.id != material.id:
                raise HTTPException(status_code=409, detail=f"Материал «{line.material_name}» уже есть")
            material.name = line.material_name
        if line.unit:
            material.unit = line.unit
        if line.unit_price_rub is not None:
            material.purchase_price_rub = line.unit_price_rub

        order_line = session.scalar(
            select(CrmOrderMaterial).where(
                CrmOrderMaterial.order_id == order_id,
                CrmOrderMaterial.material_id == material.id,
            )
        )
        required = line.required_qty if line.required_qty is not None else (line.to_buy_qty if line.to_buy_qty is not None else 1)
        if not order_line:
            session.add(
                CrmOrderMaterial(
                    order_id=order_id,
                    material_id=material.id,
                    required_qty=required or 1,
                )
            )
        elif line.required_qty is not None:
            order_line.required_qty = line.required_qty

        row = by_material.get(material.id)
        if not row:
            row = CrmOrderProcurement(order_id=order_id, material_id=material.id)
            session.add(row)
            by_material[material.id] = row

        if line.to_buy_qty is not None:
            row.to_buy_qty = line.to_buy_qty
        if line.unit_price_rub is not None:
            row.unit_price_rub = line.unit_price_rub
        if line.purchased_qty is not None:
            row.purchased_qty = line.purchased_qty
        if line.is_purchased is not None:
            row.is_purchased = line.is_purchased

    session.flush()
    _sync_order_issue(session, order)
    session.commit()
    # Return the updated computed view using the same logic as GET.
    return order_procurement(order_id=order_id, session=session)


@router.get("/field-dictionaries", response_model=list[CrmFieldDictionaryOut])
@crm_db_guard
def list_field_dictionaries(session: Session = Depends(get_session)) -> list[CrmFieldDictionaryOut]:
    _ensure_default_field_options(session)
    session.commit()
    rows = list(
        session.scalars(
            select(CrmFieldOption).order_by(CrmFieldOption.field_key, CrmFieldOption.sort_order, CrmFieldOption.id)
        )
    )
    by_key: dict[str, list[CrmFieldOption]] = {key: [] for key in CRM_DICT_FIELDS}
    for row in rows:
        by_key.setdefault(row.field_key, []).append(row)
    result = []
    for key, label in CRM_DICT_FIELDS.items():
        options = [
            CrmFieldOptionOut(
                id=opt.id,
                field_key=opt.field_key,
                value=opt.value,
                sort_order=opt.sort_order,
                is_active=opt.is_active,
            )
            for opt in by_key.get(key, [])
            if opt.is_active
        ]
        result.append(CrmFieldDictionaryOut(field_key=key, label=label, options=options, builtin=True))
    custom_rows = list(
        session.scalars(
            select(CrmCustomField)
            .where(CrmCustomField.is_active.is_(True))
            .order_by(CrmCustomField.sort_order, CrmCustomField.id)
        )
    )
    for row in custom_rows:
        options = [
            CrmFieldOptionOut(
                id=opt.id,
                field_key=opt.field_key,
                value=opt.value,
                sort_order=opt.sort_order,
                is_active=opt.is_active,
            )
            for opt in by_key.get(row.field_key, [])
            if opt.is_active
        ]
        result.append(
            CrmFieldDictionaryOut(field_key=row.field_key, label=row.label, options=options, builtin=False)
        )
    return result


@router.post(
    "/field-dictionaries",
    response_model=CrmFieldDictionaryOut,
    status_code=201,
    dependencies=[Depends(ensure_crm_dicts_writer)],
)
@crm_db_guard
def create_field_dictionary(
    payload: CrmCustomFieldCreate,
    session: Session = Depends(get_session),
) -> CrmFieldDictionaryOut:
    label = payload.label.strip()
    if len(label) < 2:
        raise HTTPException(status_code=400, detail="Укажите название поля")
    taken_labels = {item.casefold() for item in CRM_DICT_FIELDS.values()}
    taken_labels.update(
        item.casefold() for item in session.scalars(select(CrmCustomField.label))
    )
    if label.casefold() in taken_labels:
        raise HTTPException(status_code=409, detail="Такое поле уже есть")
    taken_keys = set(session.scalars(select(CrmCustomField.field_key)))
    field_key = slugify_field_key(label, taken_keys)
    sort_order = int(session.scalar(select(func.max(CrmCustomField.sort_order))) or 0) + 1
    session.add(CrmCustomField(field_key=field_key, label=label, sort_order=sort_order, is_active=True))
    session.commit()
    return CrmFieldDictionaryOut(field_key=field_key, label=label, options=[], builtin=False)


@router.delete(
    "/field-dictionaries/{field_key}",
    dependencies=[Depends(ensure_crm_dicts_writer)],
)
@crm_db_guard
def delete_field_dictionary(field_key: str, session: Session = Depends(get_session)) -> dict[str, str]:
    if field_key in CRM_DICT_FIELDS:
        raise HTTPException(status_code=400, detail="Встроенное поле нельзя удалить")
    row = session.scalar(select(CrmCustomField).where(CrmCustomField.field_key == field_key))
    if row is None:
        raise HTTPException(status_code=404, detail="Поле не найдено")
    session.execute(delete(CrmFieldOption).where(CrmFieldOption.field_key == field_key))
    session.delete(row)
    session.commit()
    return {"status": "deleted", "field_key": field_key}


@router.post(
    "/field-options",
    response_model=CrmFieldOptionOut,
    status_code=201,
    dependencies=[Depends(ensure_crm_dicts_writer)],
)
@crm_db_guard
def create_field_option(payload: CrmFieldOptionCreate, session: Session = Depends(get_session)) -> CrmFieldOptionOut:
    known_custom = session.scalar(
        select(CrmCustomField.id).where(
            CrmCustomField.field_key == payload.field_key,
            CrmCustomField.is_active.is_(True),
        )
    )
    if payload.field_key not in CRM_DICT_FIELDS and known_custom is None:
        raise HTTPException(status_code=400, detail=f"Неизвестный справочник: {payload.field_key}")
    existing = session.scalar(
        select(CrmFieldOption).where(
            CrmFieldOption.field_key == payload.field_key,
            CrmFieldOption.value == payload.value.strip(),
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Такое значение уже есть")
    row = CrmFieldOption(
        field_key=payload.field_key,
        value=payload.value.strip(),
        sort_order=payload.sort_order,
        is_active=True,
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    return CrmFieldOptionOut(
        id=row.id,
        field_key=row.field_key,
        value=row.value,
        sort_order=row.sort_order,
        is_active=row.is_active,
    )


@router.patch(
    "/field-options/{option_id}",
    response_model=CrmFieldOptionOut,
    dependencies=[Depends(ensure_crm_dicts_writer)],
)
@crm_db_guard
def update_field_option(
    option_id: int,
    payload: CrmFieldOptionUpdate,
    session: Session = Depends(get_session),
) -> CrmFieldOptionOut:
    row = session.get(CrmFieldOption, option_id)
    if not row:
        raise HTTPException(status_code=404, detail="Значение справочника не найдено")
    data = payload.model_dump(exclude_unset=True)
    if "value" in data and data["value"] is not None:
        row.value = data["value"].strip()
    if "sort_order" in data and data["sort_order"] is not None:
        row.sort_order = data["sort_order"]
    if "is_active" in data and data["is_active"] is not None:
        row.is_active = data["is_active"]
    session.commit()
    session.refresh(row)
    return CrmFieldOptionOut(
        id=row.id,
        field_key=row.field_key,
        value=row.value,
        sort_order=row.sort_order,
        is_active=row.is_active,
    )


@router.delete("/field-options/{option_id}", dependencies=[Depends(ensure_can_delete)])
@crm_db_guard
def delete_field_option(option_id: int, session: Session = Depends(get_session)) -> dict[str, str]:
    row = session.get(CrmFieldOption, option_id)
    if not row:
        raise HTTPException(status_code=404, detail="Значение справочника не найдено")
    session.delete(row)
    session.commit()
    return {"status": "deleted", "option_id": str(option_id)}


@router.get("/calendar", response_model=list[CrmOrderOut])
@crm_db_guard
def calendar_orders(session: Session = Depends(get_session), auth: AuthContext = Depends(get_auth_context)) -> list[CrmOrderOut]:
    """Calendar entries: status changes + delivery dates (with install address)."""
    orders = list(session.scalars(select(CrmProductionOrder).order_by(CrmProductionOrder.id.desc())))
    items: list[CrmOrderOut] = []
    for order in orders:
        items.append(_order_out(session, order, calendar_kind="status"))
        if order.delivery_date is not None:
            delivery_item = _order_out(session, order, calendar_kind="delivery")
            # Pin calendar day to delivery_date via status_changed_at for frontend grouping
            delivery_item.status_changed_at = datetime(
                order.delivery_date.year,
                order.delivery_date.month,
                order.delivery_date.day,
                12,
                0,
                tzinfo=timezone.utc,
            ).isoformat()
            items.append(delivery_item)
        started = moscow_date(order.created_at)
        for stage, days in (order.stage_workdays or {}).items():
            deadline_item = _order_out(session, order, calendar_kind="stage_deadline", calendar_stage=stage)
            deadline = add_working_days(started, int(days))
            deadline_item.status_changed_at = datetime(
                deadline.year, deadline.month, deadline.day, 12, 0, tzinfo=timezone.utc
            ).isoformat()
            items.append(deadline_item)
    return [restrict_order_output(item, auth) for item in items]


@router.get("/calendar/deadline")
@crm_db_guard
def contract_deadline(
    signature_date: date,
    workdays: int = Query(ge=1, le=366),
    session: Session = Depends(get_session),
) -> dict:
    """Preview the contract term without reserving or changing an order."""
    try:
        deadline = add_working_days(signature_date, workdays)
    except OverflowError:
        raise HTTPException(status_code=422, detail="Дата исполнения выходит за допустимый диапазон")
    orders = session.scalars(
        select(CrmProductionOrder)
        .where(
            CrmProductionOrder.delivery_date == deadline,
            CrmProductionOrder.status.not_in(CRM_DECLINED_STATUSES),
        )
        .order_by(CrmProductionOrder.id)
    )
    return {
        "deadline": deadline.isoformat(),
        "orders": [{"id": order.id, "title": order.title, "install_address": order.install_address} for order in orders],
    }


@router.post("/seed-demo", dependencies=[Depends(ensure_can_delete)])
@crm_db_guard
def seed_crm_demo(session: Session = Depends(get_session)) -> dict[str, str]:
    del session
    raise HTTPException(
        status_code=410,
        detail="Демо-данные CRM отключены. Создайте материалы и заказы из реальных 3D-проектов.",
    )
