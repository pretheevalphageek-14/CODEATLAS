import pytest

from app.services.architecture_service import _resolve_internal_target


@pytest.mark.parametrize(
    "target,source,paths,expected",
    [
        ("../lib/api", "src/components/a.tsx", {"src/lib/api.ts", "src/components/lib/api.ts"}, "src/lib/api.ts"),
        ("./utils", "a.ts", {"utils.ts"}, "utils.ts"),
        ("..models", "app/services/s.py", {"app/models.py"}, "app/models.py"),
        (".user", "app/models/a.py", {"app/models/user.py"}, "app/models/user.py"),
        ("@/lib/api", "frontend/src/app/page.tsx", {"frontend/src/lib/api.ts"}, "frontend/src/lib/api.ts"),
        ("app.core.config", "backend/app/main.py", {"backend/app/core/config.py"}, "backend/app/core/config.py"),
        ("api", "src/a.ts", {"src/myapi.ts"}, None),
    ],
)
def test_resolve_internal_target(target, source, paths, expected):
    assert _resolve_internal_target(target, source, paths) == expected
