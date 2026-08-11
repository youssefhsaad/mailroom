from ingest.incremental_run import _ids_after_date


def test_ids_after_date_returns_items_newer_than_previous_generation():
    triage = {
        "items": [
            {"id": "old", "date": "2026-06-08T18:29:16+00:00"},
            {"id": "new", "date": "2026-06-08T18:29:17+00:00"},
            {"id": "undated", "date": ""},
        ]
    }

    assert _ids_after_date(triage, "2026-06-08T18:29:16+00:00") == {"new"}
