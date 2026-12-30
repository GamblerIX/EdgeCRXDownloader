"""Tests for ``core.downloader`` – resolve_target logic."""

from __future__ import annotations

import pytest

from core.downloader import (
    DownloadError,
    EventType,
    download_extensions,
    download_one,
    resolve_target,
)
from core.extension import DownloadInputPayload


class TestResolveTarget:
    def test_valid_direct_id(self) -> None:
        inp = DownloadInputPayload(line_number=1, value="iikmkjmpaadaobahmlepeloendndfphd")
        target = resolve_target(inp)
        assert target.extension_id == "iikmkjmpaadaobahmlepeloendndfphd"
        assert target.line_number == 1

    def test_valid_url(self) -> None:
        inp = DownloadInputPayload(
            line_number=2,
            value="https://microsoftedge.microsoft.com/addons/detail/name/iikmkjmpaadaobahmlepeloendndfphd",
        )
        target = resolve_target(inp)
        assert target.extension_id == "iikmkjmpaadaobahmlepeloendndfphd"

    def test_invalid_raises(self) -> None:
        inp = DownloadInputPayload(line_number=3, value="not-valid")
        with pytest.raises(DownloadError):
            resolve_target(inp)

    def test_empty_raises(self) -> None:
        inp = DownloadInputPayload(line_number=4, value="")
        with pytest.raises(DownloadError):
            resolve_target(inp)


class _FakeResponse:
    ok = True
    status_code = 200
    headers = {"Content-Length": "11"}

    def __init__(self) -> None:
        self.closed = False

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback) -> None:
        self.closed = True

    def iter_content(self, chunk_size: int):
        assert chunk_size > 0
        # Empty chunks are legal for requests streaming responses and should
        # not produce a zero-byte progress event.
        yield b""
        yield b"Cr24"
        yield b"payload"


class _FakeSession:
    def __init__(self, response: _FakeResponse) -> None:
        self.response = response
        self.closed = False

    def get(self, url: str, *, stream: bool, timeout: int):
        assert stream is True
        assert timeout > 0
        assert "id%3D" in url
        return self.response

    def close(self) -> None:
        self.closed = True


def test_download_one_replaces_existing_file_and_closes_response(tmp_path) -> None:
    extension_id = "iikmkjmpaadaobahmlepeloendndfphd"
    target = resolve_target(DownloadInputPayload(1, extension_id))
    output = tmp_path / f"{extension_id}.crx"
    output.write_bytes(b"old file")
    response = _FakeResponse()
    events = []

    outcome = download_one(
        _FakeSession(response), tmp_path, target, 1, 1, events.append
    )

    assert output.read_bytes() == b"Cr24payload"
    assert outcome.bytes_written == len(b"Cr24payload")
    assert response.closed is True
    assert [event.event_type for event in events] == [
        EventType.ITEM_STARTED,
        EventType.ITEM_PROGRESS,
        EventType.ITEM_PROGRESS,
        EventType.ITEM_SUCCEEDED,
    ]


def test_download_extensions_rejects_blank_save_directory() -> None:
    with pytest.raises(DownloadError, match="路径为空"):
        download_extensions(
            [DownloadInputPayload(1, "iikmkjmpaadaobahmlepeloendndfphd")],
            "   ",
            lambda event: None,
        )


def test_download_one_cleans_temp_file_when_start_event_fails(tmp_path) -> None:
    extension_id = "iikmkjmpaadaobahmlepeloendndfphd"
    target = resolve_target(DownloadInputPayload(1, extension_id))

    def fail_on_event(event) -> None:
        raise RuntimeError("event consumer failed")

    with pytest.raises(RuntimeError, match="event consumer failed"):
        download_one(
            _FakeSession(_FakeResponse()), tmp_path, target, 1, 1, fail_on_event
        )

    assert list(tmp_path.glob("*.partial")) == []


def test_download_extensions_closes_session(monkeypatch, tmp_path) -> None:
    session = _FakeSession(_FakeResponse())
    monkeypatch.setattr("core.downloader._build_session", lambda: session)

    summary = download_extensions(
        [DownloadInputPayload(1, "not-an-extension")], str(tmp_path), lambda event: None
    )

    assert summary.failure_count == 1
    assert session.closed is True
