from services.catalog_service.app.schemas import PricingSettings
from common.spreadsheet_pricing import default_pricing_config


def test_descriptions_survive_pricing_validation():
    config = default_pricing_config()
    config["tiers"][2].update(description="Новая отделка", specs=["МДФ", "Другие петли"])
    saved = PricingSettings.model_validate(config).model_dump()
    assert saved["tiers"][2]["description"] == "Новая отделка"
    assert saved["tiers"][2]["specs"] == ["МДФ", "Другие петли"]


def test_old_pricing_settings_remain_compatible():
    saved = PricingSettings.model_validate(default_pricing_config()).model_dump()
    assert saved["tiers"][2]["description"] is None
