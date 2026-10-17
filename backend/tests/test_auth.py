"""Authentication and role-based access control."""
from __future__ import annotations

from tests.conftest import ADMIN_EMAIL, ADMIN_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD


def test_login_returns_tokens(client, users):
    response = client.post(
        "/api/v1/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"] and body["refresh_token"]
    assert body["expires_in"] > 0


def test_login_rejects_bad_password(client, users):
    response = client.post(
        "/api/v1/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong-password"}
    )
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"


def test_login_rejects_unknown_and_malformed(client, users):
    unknown = client.post(
        "/api/v1/auth/login", json={"email": "nobody@milkleger.app", "password": "whatever123"}
    )
    assert unknown.status_code == 401
    malformed = client.post("/api/v1/auth/login", json={"email": "not-an-email", "password": "x"})
    assert malformed.status_code == 422
    assert malformed.json()["code"] == "validation_error"


def test_deactivated_user_cannot_sign_in(client, db, users):
    users["staff"].is_active = False
    db.commit()
    response = client.post(
        "/api/v1/auth/login", json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD}
    )
    assert response.status_code == 401


def test_me_requires_token(client, users, admin_headers):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    me = client.get("/api/v1/auth/me", headers=admin_headers)
    assert me.status_code == 200
    assert me.json()["email"] == ADMIN_EMAIL
    assert me.json()["role"] == "admin"


def test_refresh_token_flow(client, users):
    login = client.post(
        "/api/v1/auth/login", json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD}
    ).json()
    refreshed = client.post("/api/v1/auth/refresh", json={"refresh_token": login["refresh_token"]})
    assert refreshed.status_code == 200
    assert refreshed.json()["access_token"]
    # an access token must not be usable as a refresh token
    rejected = client.post("/api/v1/auth/refresh", json={"refresh_token": login["access_token"]})
    assert rejected.status_code == 401


def test_staff_cannot_reach_admin_endpoints(client, staff_headers, admin_headers):
    assert client.get("/api/v1/users", headers=staff_headers).status_code == 403
    assert client.get("/api/v1/audit-logs", headers=staff_headers).status_code == 403
    assert client.get("/api/v1/users", headers=admin_headers).status_code == 200


def test_change_password(client, users, staff_headers):
    bad = client.post(
        "/api/v1/auth/change-password",
        headers=staff_headers,
        json={"current_password": "nope", "new_password": "BrandNew@123"},
    )
    assert bad.status_code == 422

    ok = client.post(
        "/api/v1/auth/change-password",
        headers=staff_headers,
        json={"current_password": STAFF_PASSWORD, "new_password": "BrandNew@123"},
    )
    assert ok.status_code == 204
    assert (
        client.post("/api/v1/auth/login", json={"email": STAFF_EMAIL, "password": "BrandNew@123"}).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/auth/login", json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD}
        ).status_code
        == 401
    )


def test_admin_can_manage_users(client, admin_headers):
    created = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={
            "email": "newperson@milkleger.app",
            "full_name": "New Person",
            "password": "Str0ngPass!23",
            "role": "staff",
        },
    )
    assert created.status_code == 201, created.text
    user_id = created.json()["id"]

    duplicate = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={
            "email": "newperson@milkleger.app",
            "full_name": "Dup",
            "password": "Str0ngPass!23",
        },
    )
    assert duplicate.status_code == 409

    updated = client.patch(
        f"/api/v1/users/{user_id}", headers=admin_headers, json={"role": "admin"}
    )
    assert updated.json()["role"] == "admin"

    deactivated = client.delete(f"/api/v1/users/{user_id}", headers=admin_headers)
    assert deactivated.status_code == 200
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "newperson@milkleger.app", "password": "Str0ngPass!23"},
        ).status_code
        == 401
    )


def test_admin_cannot_deactivate_self(client, admin_headers, users):
    response = client.delete(f"/api/v1/users/{users['admin'].id}", headers=admin_headers)
    assert response.status_code == 409


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["database"] == "ok"
