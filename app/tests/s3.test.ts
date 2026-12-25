import { describe, expect, it } from "vitest";

/*
 * The S3 driver against a real S3-compatible server. Runs only when S3_TEST_ENDPOINT is set, e.g.
 *   pip install "moto[server]" && moto_server -p 5055
 *   S3_TEST_ENDPOINT=http://localhost:5055 npx vitest run tests/s3.test.ts
 */
const endpoint = process.env.S3_TEST_ENDPOINT;

describe.skipIf(!endpoint)("S3 storage driver", () => {
  it("uploads in parts through signed URLs, resumes, completes, reads ranges and deletes", async () => {
    Object.assign(process.env, {
      STORAGE_DRIVER: "s3", S3_ENDPOINT: endpoint, S3_REGION: "us-east-1", S3_BUCKET: "aimstrat-test",
      S3_ACCESS_KEY_ID: "test", S3_SECRET_ACCESS_KEY: "test", S3_FORCE_PATH_STYLE: "true",
    });
    const { S3Client, CreateBucketCommand } = await import("@aws-sdk/client-s3");
    await new S3Client({ endpoint, region: "us-east-1", forcePathStyle: true, credentials: { accessKeyId: "test", secretAccessKey: "test" } })
      .send(new CreateBucketCommand({ Bucket: "aimstrat-test" }))
      .catch(() => undefined);
    const { S3Storage } = await import("@/lib/storage/s3");
    const s = new S3Storage();

    const part = 5 * 1024 * 1024;
    const data = new Uint8Array(part * 2 + 1234).map((_, i) => i % 251);
    const key = "clips/u/test.mp4";
    const { uploadId } = await s.createMultipart(key, "video/mp4");

    // The browser PUTs each part to a signed URL, with no credentials of its own.
    const put = async (n: number) => {
      const url = await s.signPart(key, uploadId, n, 600);
      const r = await fetch(url, { method: "PUT", body: data.slice((n - 1) * part, n * part) });
      expect(r.status).toBe(200);
    };
    await put(1);
    await put(3);
    expect((await s.listParts(key, uploadId)).map((p) => p.partNumber)).toEqual([1, 3]); // resume sees what is there
    await put(2);
    const parts = await s.listParts(key, uploadId);
    expect(parts.map((p) => p.size)).toEqual([part, part, 1234]);
    await s.completeMultipart(key, uploadId, parts);

    expect(await s.size(key)).toBe(data.length);
    expect(Array.from(await s.readRange(key, part - 2, part + 1))).toEqual(Array.from(data.slice(part - 2, part + 2)));
    const got = await fetch(await s.signGet(key, 600), { headers: { Range: "bytes=0-9" } });
    expect(got.status).toBe(206);
    expect(Array.from(new Uint8Array(await got.arrayBuffer()))).toEqual(Array.from(data.slice(0, 10)));

    await s.delete(key);
    expect(await s.size(key)).toBeNull();
  });
});
