import os, sys, json, base64, hashlib, hmac, datetime, urllib.request

SECRET_ID = os.environ.get("TENCENT_SECRET_ID", "")
SECRET_KEY = os.environ.get("TENCENT_SECRET_KEY", "")
IMAGE_PATH = sys.argv[1]

SERVICE = "ocr"
HOST = "ocr.tencentcloudapi.com"
VERSION = "2018-11-19"
ACTION = "RecognizeTableOCR"
REGION = "ap-guangzhou"

def sha256(msg):
    return hashlib.sha256(msg if isinstance(msg, bytes) else msg.encode()).hexdigest()

def hmac_sha256(key, msg):
    return hmac.new(key if isinstance(key, bytes) else key.encode(), msg.encode(), hashlib.sha256).digest()

with open(IMAGE_PATH, "rb") as f:
    img_b64 = base64.b64encode(f.read()).decode()

payload = json.dumps({"ImageBase64": img_b64}, ensure_ascii=False)
ts = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
date = datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%Y-%m-%d")

canonical_headers = f"content-type:application/json; charset=utf-8\nhost:{HOST}\n"
signed_headers = "content-type;host"
canonical_request = "\n".join(["POST", "/", "", canonical_headers, signed_headers, sha256(payload)])
credential_scope = f"{date}/{SERVICE}/tc3_request"
string_to_sign = "\n".join(["TC3-HMAC-SHA256", str(ts), credential_scope, sha256(canonical_request)])
k_date = hmac_sha256(("TC3" + SECRET_KEY), date)
k_service = hmac_sha256(k_date, SERVICE)
k_signing = hmac_sha256(k_service, "tc3_request")
signature = hmac.new(k_signing, string_to_sign.encode(), hashlib.sha256).hexdigest()
authorization = f"TC3-HMAC-SHA256 Credential={SECRET_ID}/{credential_scope}, SignedHeaders={signed_headers}, Signature={signature}"

req = urllib.request.Request(
    f"https://{HOST}",
    data=payload.encode(),
    headers={
        "Authorization": authorization,
        "Content-Type": "application/json; charset=utf-8",
        "Host": HOST,
        "X-TC-Action": ACTION,
        "X-TC-Timestamp": str(ts),
        "X-TC-Version": VERSION,
        "X-TC-Region": REGION,
    },
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=30) as resp:
        result = json.loads(resp.read().decode())
except urllib.error.HTTPError as e:
    print("HTTP_ERROR", e.code, e.read().decode()[:500]); sys.exit(1)

r = result.get("Response", {})
if "Error" in r:
    print("API_ERROR", json.dumps(r["Error"], ensure_ascii=False)); sys.exit(1)

dets = r.get("TextDetections", [])
print("识别到", len(dets), "行文字：")
for d in dets:
    print(" -", d.get("Text", ""))
