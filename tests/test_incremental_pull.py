from ingest.gmail_pull import _query_for_pull, _is_after_since
from ingest.graph_pull import _messages_url


def test_gmail_incremental_query_uses_day_before_latest_cached_date():
    assert _query_for_pull(120, "2026-06-08T18:29:16+00:00") == "after:2026/6/7"


def test_gmail_full_query_keeps_window_when_no_since_date():
    assert _query_for_pull(120, None) == "newer_than:120d"


def test_gmail_filters_metadata_results_after_precise_since_date():
    assert _is_after_since("2026-06-08T18:29:17+00:00", "2026-06-08T18:29:16+00:00")
    assert not _is_after_since("2026-06-08T18:29:16+00:00", "2026-06-08T18:29:16+00:00")


def test_gmail_date_filter_normalizes_naive_message_dates_to_utc():
    assert _is_after_since("2026-06-08T18:29:17", "2026-06-08T18:29:16+00:00")


def test_graph_incremental_url_uses_gt_filter():
    url = _messages_url("2026-06-08T18:29:16+00:00", 120)

    assert "receivedDateTime gt 2026-06-08T18:29:16Z" in url
    assert "$top=50" in url
