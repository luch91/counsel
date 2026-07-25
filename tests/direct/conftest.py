import os

import pytest


@pytest.fixture(scope="session", autouse=True)
def genlayer_windows_temporary_file_cleanup():
    if os.name != "nt":
        yield
        return

    original_unlink = os.unlink
    pending_paths = []

    def unlink_after_stdin_restore(path, *args, **kwargs):
        try:
            original_unlink(path, *args, **kwargs)
        except PermissionError:
            pending_paths.append(path)

    os.unlink = unlink_after_stdin_restore
    try:
        yield
    finally:
        os.unlink = original_unlink
        for path in pending_paths:
            try:
                original_unlink(path)
            except FileNotFoundError:
                pass
