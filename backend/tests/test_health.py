from app.api.routes.health import health_check


def test_health_endpoint_returns_ok():
    response = health_check()
    assert response.status == "ok"
    assert response.service == "ChurnIQ API"
    assert response.version is not None
    assert response.timestamp is not None
