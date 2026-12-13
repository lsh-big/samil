import io
import json

import fitz


def make_pdf(text: str) -> bytes:
    doc = fitz.open()
    doc.new_page().insert_text((50, 50), text)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_login_and_me(client, auth):
    assert client.post("/api/auth/login", json={"username": "admin", "password": "wrong"}).status_code == 401
    assert client.get("/api/auth/me").status_code == 401
    me = client.get("/api/auth/me", headers=auth("admin")).json()
    assert me["role"] == "super_admin" and "user:manage" in me["permissions"]


def test_dashboard_counts_from_db(client, auth):
    data = client.get("/api/dashboard", headers=auth()).json()
    assert data["stats"]["total_drawings"] == 24
    assert data["stats"]["parts"] == 100
    assert data["stats"]["documents"] == 10
    assert sum(m["count"] for m in data["monthly_drawings"]) <= 24
    assert len(data["project_status"]) == 8


def test_restricted_drawings_hidden_from_viewer(client, auth):
    admin_total = client.get("/api/drawings", headers=auth()).json()["total"]
    viewer_total = client.get("/api/drawings", headers=auth("viewer")).json()["total"]
    assert admin_total - viewer_total == 2


def test_role_permissions_enforced(client, auth):
    d = client.get("/api/drawings", headers=auth("viewer")).json()["items"][0]
    vid = d["current_version"]["id"]
    assert client.get(f"/api/drawings/versions/{vid}/download", headers=auth("viewer")).status_code == 403
    assert client.get(f"/api/drawings/versions/{vid}/download", headers=auth("production")).status_code == 200
    assert client.delete(f"/api/drawings/{d['id']}", headers=auth("designer")).status_code == 403
    assert client.get("/api/users", headers=auth("designer")).status_code == 403
    r = client.patch(f"/api/drawings/{d['id']}/review", json={"status": "승인 완료"}, headers=auth("designer"))
    assert r.status_code == 403


def test_create_update_version_delete_flow(client, auth):
    h = auth("designer")
    meta = {"drawing_no": "TEST-001", "title": "테스트 도면", "floors": 10, "export_country": "베트남"}
    files = {"file": ("test.pdf", make_pdf("PANEL ALPHA\nRELAY ONE"), "application/pdf")}
    r = client.post("/api/drawings", data={"metadata": json.dumps(meta)}, files=files, headers=h)
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["current_version"]["version_label"] == "A"
    assert "PANEL ALPHA" in d["extracted_text"]
    dup = client.post("/api/drawings", data={"metadata": json.dumps(meta)},
                      files={"file": ("t.pdf", make_pdf("x"), "application/pdf")}, headers=h)
    assert dup.status_code == 409

    r = client.put(f"/api/drawings/{d['id']}", json={"floors": 12, "notes": "수정"}, headers=h)
    assert r.json()["floors"] == 12

    files = {"file": ("test_b.pdf", make_pdf("PANEL ALPHA\nRELAY TWO\nSPD ADDED"), "application/pdf")}
    r = client.post(f"/api/drawings/{d['id']}/versions", data={"change_note": "릴레이 변경"}, files=files, headers=h)
    assert r.status_code == 201 and r.json()["version_label"] == "B"

    detail = client.get(f"/api/drawings/{d['id']}", headers=h).json()
    assert [v["version_label"] for v in detail["versions"]] == ["B", "A"]
    a_id, b_id = detail["versions"][1]["id"], detail["versions"][0]["id"]
    cmp = client.get(f"/api/compare?left={a_id}&right={b_id}", headers=h).json()
    assert "SPD ADDED" in cmp["text"]["added"]
    assert {"before": "RELAY ONE", "after": "RELAY TWO"} in cmp["text"]["modified"]
    report = client.get(f"/api/compare/report?left={a_id}&right={b_id}", headers=h)
    assert report.status_code == 200 and "SPD ADDED" in report.text

    history = client.get(f"/api/drawings/{d['id']}/history", headers=h).json()
    assert {"drawing_create", "drawing_update", "drawing_version"} <= {x["action"] for x in history}

    assert client.delete(f"/api/drawings/{d['id']}", headers=auth("labadmin")).status_code == 200
    assert client.get(f"/api/drawings/{d['id']}", headers=h).status_code == 404


def test_upload_validation(client, auth):
    h = auth("designer")
    meta = json.dumps({"drawing_no": "BAD-1", "title": "bad"})
    r = client.post("/api/drawings", data={"metadata": meta}, files={"file": ("x.exe", b"MZ..", "application/x")}, headers=h)
    assert r.status_code == 400
    r = client.post("/api/drawings", data={"metadata": meta}, files={"file": ("fake.pdf", b"not a pdf", "application/pdf")},
                    headers=h)
    assert r.status_code == 400


def test_preview_pages(client, auth):
    d = client.get("/api/drawings", params={"q": "DEMO-OL"}, headers=auth()).json()["items"][0]
    vid = d["current_version"]["id"]
    info = client.get(f"/api/drawings/versions/{vid}/preview", headers=auth()).json()
    assert info["previewable"] and info["page_count"] == 1
    png = client.get(f"/api/drawings/versions/{vid}/pages/1", headers=auth())
    assert png.status_code == 200 and png.content.startswith(b"\x89PNG")
    assert client.get(f"/api/drawings/versions/{vid}/pages/9", headers=auth()).status_code == 404


def test_search_scoring(client, auth):
    r = client.post("/api/search/drawings", json={"query": "베트남 수출용 20층 이상 엘리베이터 제어반 도면을 찾아줘"},
                    headers=auth()).json()
    fields = {c["field"] for c in r["conditions"]}
    assert {"export_country", "floors"} <= fields
    assert r["results"], r
    top = r["results"][0]
    assert top["score"] == 100.0
    assert top["drawing"]["export_country"] == "베트남" and top["drawing"]["floors"] >= 20
    for item in r["results"]:
        assert item["score"] == round(item["earned_weight"] / item["total_weight"] * 100, 1)


def test_dxf_compare(client, auth):
    d = client.get("/api/drawings", params={"q": "DEMO-DXF"}, headers=auth()).json()["items"]
    dxf = next(x for x in d if x["version_count"] == 2)
    detail = client.get(f"/api/drawings/{dxf['id']}", headers=auth()).json()
    assert "COMPONENTS" in detail["analysis"]["layers"]
    b, a = detail["versions"][0]["id"], detail["versions"][1]["id"]
    cmp = client.get(f"/api/compare?left={a}&right={b}", headers=auth()).json()
    assert cmp["dxf"]["blocks"]["added"] == ["SPD"]
    assert "ANNOTATION" in cmp["dxf"]["layers"]["added"]


def test_user_management(client, auth):
    h = auth("admin")
    r = client.post("/api/users", json={"username": "newuser", "full_name": "신규", "role": "viewer",
                                        "password": "Password123"}, headers=h)
    assert r.status_code == 201
    uid = r.json()["id"]
    assert client.post("/api/auth/login", json={"username": "newuser", "password": "Password123"}).status_code == 200
    client.put(f"/api/users/{uid}", json={"is_active": False}, headers=h)
    assert client.post("/api/auth/login", json={"username": "newuser", "password": "Password123"}).status_code == 403


def test_search_query_parsing_edge_cases(client, auth):
    r = client.post("/api/search/drawings", json={"query": "10층 이상 20층 이하 1,350 kg"}, headers=auth()).json()
    conds = [c["condition"] for c in r["conditions"]]
    assert sum("층" in c for c in conds) == 2
    assert any("1350" in c for c in conds)
    for item in r["results"]:
        floors = item["drawing"]["floors"]
        if item["score"] == 100:
            assert 10 <= floors <= 20


def test_password_byte_limit_and_version_review_reset(client, auth):
    h = auth()
    r = client.post("/api/users", json={"username": "longpw", "full_name": "x", "role": "viewer", "password": "가" * 25}, headers=h)
    assert r.status_code == 422
    meta = {"drawing_no": "T-REVIEW-1", "title": "검토 테스트"}
    d = client.post("/api/drawings", data={"metadata": json.dumps(meta)},
                    files={"file": ("a.pdf", make_pdf("A"), "application/pdf")}, headers=h).json()
    v = client.post(f"/api/drawings/{d['id']}/versions", data={"change_note": "c", "version_label": "C"},
                    files={"file": ("b.pdf", make_pdf("B"), "application/pdf")}, headers=h).json()
    assert v["version_label"] == "C"
    assert client.patch(f"/api/drawings/{d['id']}/review", json={"status": "검토 중"}, headers=h).status_code == 200
    v2 = client.post(f"/api/drawings/{d['id']}/versions", data={"change_note": "d"},
                     files={"file": ("c.pdf", make_pdf("C2"), "application/pdf")}, headers=h).json()
    assert v2["version_label"] == "D"
    assert client.get(f"/api/drawings/{d['id']}", headers=h).json()["review_status"] == "작성 중"
    approve = {"status": "승인 완료", "version_id": v["id"]}
    assert client.patch(f"/api/drawings/{d['id']}/review", json=approve, headers=h).status_code == 409
    approve["version_id"] = v2["id"]
    assert client.patch(f"/api/drawings/{d['id']}/review", json=approve, headers=h).status_code == 200


def test_dashboard_activity_scoped_without_permission(client, auth):
    data = client.get("/api/dashboard", headers=auth("viewer")).json()
    assert all(a["user"] == data["recent_activity"][0]["user"] for a in data["recent_activity"])
