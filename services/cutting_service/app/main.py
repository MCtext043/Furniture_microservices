import json

from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from common.jwt_auth import ensure_can_delete, ensure_cutting_runner
from common.messaging import publish_event

from .db import get_session
from .models import CuttingJob
from .optimizer import optimize_sheet
from .schemas import CuttingJobDetail, CuttingJobOut, CuttingRequest, CuttingResponse


app = FastAPI(
    title="Furniture Cutting Service",
    description="Оптимизация раскроя деталей на листах ДСП.",
    version="0.1.0",
)


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


def compute_cutting(payload: CuttingRequest) -> CuttingResponse:
    placements, unplaced_parts, total_sheets = optimize_sheet(payload.sheet_width, payload.sheet_height, payload.parts)
    requested_count = sum(part.quantity for part in payload.parts)
    used_area = sum(item.width * item.height for item in placements)
    sheet_area = payload.sheet_width * payload.sheet_height
    all_sheets_area = sheet_area * total_sheets
    total_unused_area = max(all_sheets_area - used_area, 0)
    utilization = round((used_area / all_sheets_area) * 100, 2) if all_sheets_area else 0

    sheet_rows = []
    for idx in range(total_sheets):
        per_sheet = [p for p in placements if p.sheet_index == idx]
        per_sheet_area = sum(item.width * item.height for item in per_sheet)
        per_sheet_unused = max(sheet_area - per_sheet_area, 0)
        per_sheet_util = round((per_sheet_area / sheet_area) * 100, 2) if sheet_area else 0
        sheet_rows.append(
            {
                "sheet_index": idx,
                "placements": per_sheet,
                "utilized_area": per_sheet_area,
                "unused_area": per_sheet_unused,
                "utilization_percent": per_sheet_util,
            }
        )

    return CuttingResponse(
        job_id=None,
        placed_count=len(placements),
        requested_count=requested_count,
        utilization_percent=utilization,
        total_used_area=used_area,
        total_unused_area=total_unused_area,
        total_sheets=total_sheets,
        sheets=sheet_rows,
        unplaced_parts=unplaced_parts,
        placements=placements,
    )


@app.post("/quote", response_model=CuttingResponse)
def quote(payload: CuttingRequest) -> CuttingResponse:
    """Nesting quote for project pricing. Does not persist a production job."""
    return compute_cutting(payload)


@app.post("/optimize", response_model=CuttingResponse, dependencies=[Depends(ensure_cutting_runner)])
def optimize(payload: CuttingRequest, session: Session = Depends(get_session)) -> CuttingResponse:
    response = compute_cutting(payload)

    job = CuttingJob(
        sheet_width=payload.sheet_width,
        sheet_height=payload.sheet_height,
        parts_count=response.requested_count,
        placed_count=response.placed_count,
        utilization_percent=int(response.utilization_percent),
    )
    session.add(job)
    session.flush()
    response.job_id = job.id

    job.result_json = json.dumps(response.model_dump(mode="json"))
    session.commit()
    session.refresh(job)
    publish_event(
        "cutting.job.completed",
        {
            "job_id": job.id,
            "placed_count": job.placed_count,
            "utilization_percent": job.utilization_percent,
        },
    )

    return response


def _job_out(job: CuttingJob) -> CuttingJobOut:
    return CuttingJobOut(
        id=job.id,
        sheet_width=job.sheet_width,
        sheet_height=job.sheet_height,
        parts_count=job.parts_count,
        placed_count=job.placed_count,
        utilization_percent=job.utilization_percent,
        created_at=job.created_at,
        has_result=bool(job.result_json),
    )


@app.get("/jobs", response_model=list[CuttingJobOut], dependencies=[Depends(ensure_cutting_runner)])
def list_jobs(session: Session = Depends(get_session)) -> list[CuttingJobOut]:
    rows = list(session.scalars(select(CuttingJob).order_by(CuttingJob.id.desc()).limit(100)))
    return [_job_out(row) for row in rows]


@app.get("/jobs/{job_id}", response_model=CuttingJobDetail, dependencies=[Depends(ensure_cutting_runner)])
def get_job(job_id: int, session: Session = Depends(get_session)) -> CuttingJobDetail:
    job = session.get(CuttingJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Задача раскроя не найдена")
    result = None
    if job.result_json:
        try:
            payload = json.loads(job.result_json)
            payload.pop("job_id", None)
            result = CuttingResponse(**payload)
        except (json.JSONDecodeError, TypeError, ValueError):
            result = None
    return CuttingJobDetail(**_job_out(job).model_dump(), result=result)


@app.delete("/jobs", dependencies=[Depends(ensure_can_delete)])
def clear_jobs(session: Session = Depends(get_session)) -> dict[str, int]:
    deleted = session.execute(delete(CuttingJob)).rowcount or 0
    session.commit()
    return {"deleted": deleted}
