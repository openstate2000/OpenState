import Link from "next/link";

import { getAdminOverview } from "@/lib/admin";
import { formatBaht, formatThaiDate, parseAmount } from "@/lib/format";

const VERSION_STATUS: Record<string, string> = {
  STAGED: "รอเผยแพร่",
  PUBLISHED: "เผยแพร่อยู่",
  SUPERSEDED: "ถูกแทนที่",
  WITHDRAWN: "ถอนแล้ว",
};

const RUN_STATUS: Record<string, string> = {
  RUNNING: "กำลังนำเข้า",
  SUCCEEDED: "สำเร็จ",
  VALIDATION_FAILED: "ไม่ผ่านการตรวจ",
  FAILED: "ล้มเหลว",
};

function amount(value: string | null) {
  return value === null ? "-" : formatBaht(parseAmount(value));
}

export default async function AdminPage() {
  const { versions, runs, files, glossary } = await getAdminOverview();
  return (
    <>
      <h1>สถานะข้อมูล</h1>

      <section aria-labelledby="versions-heading">
        <h2 id="versions-heading">รุ่นข้อมูลและสถานะการเผยแพร่</h2>
        <div className="table-scroll">
          <table className="share-table">
            <thead>
              <tr>
                <th scope="col">รุ่น</th>
                <th scope="col">ปี / สถานะเอกสาร</th>
                <th scope="col">สถานะ</th>
                <th scope="col" className="num">รายการ</th>
                <th scope="col" className="num">ยอดรวม</th>
                <th scope="col">เผยแพร่</th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.dataset_version_id}>
                  <th scope="row">
                    <Link href={`/admin/runs/${v.import_run_id}`}>{v.dataset_version_id}</Link>
                  </th>
                  <td>
                    {v.fiscal_year} {v.budget_stage}
                  </td>
                  <td>{VERSION_STATUS[v.status] ?? v.status}</td>
                  <td className="num">{Number(v.row_count).toLocaleString("en-US")}</td>
                  <td className="num">{amount(v.total_amount)}</td>
                  <td>{v.published_at ? `${formatThaiDate(v.published_at, true)} โดย ${v.published_by}` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {versions.length === 0 ? <p>ยังไม่มีรุ่นข้อมูล</p> : null}
      </section>

      <section aria-labelledby="runs-heading">
        <h2 id="runs-heading">ประวัติการนำเข้า (50 ครั้งล่าสุด)</h2>
        <div className="table-scroll">
          <table className="share-table">
            <thead>
              <tr>
                <th scope="col">ครั้งที่</th>
                <th scope="col">ไฟล์</th>
                <th scope="col">ผล</th>
                <th scope="col">กฎ</th>
                <th scope="col">เริ่ม</th>
                <th scope="col" className="num">รายการ</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.importRunId}>
                  <th scope="row">
                    <Link href={`/admin/runs/${r.importRunId}`}>{r.importRunId}</Link>
                  </th>
                  <td>
                    {r.sourceId} {r.fiscalYear}
                    <span className="exact">{r.storedPath}</span>
                  </td>
                  <td className={`run-${r.status.toLowerCase()}`}>
                    {RUN_STATUS[r.status] ?? r.status}
                    {r.errorSummary ? <span className="exact">{r.errorSummary}</span> : null}
                  </td>
                  <td>
                    ERROR ไม่ผ่าน {r.failedErrors} · WARNING {r.warnings}
                  </td>
                  <td>{formatThaiDate(r.startedAt, true)}</td>
                  <td className="num">{r.rowCount === null ? "-" : r.rowCount.toLocaleString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {runs.length === 0 ? <p>ยังไม่มีการนำเข้า</p> : null}
      </section>

      <section aria-labelledby="files-heading">
        <h2 id="files-heading">ไฟล์ต้นทางที่ลงทะเบียน</h2>
        <div className="table-scroll">
          <table className="share-table">
            <thead>
              <tr>
                <th scope="col">แหล่ง</th>
                <th scope="col">ไฟล์</th>
                <th scope="col">ปี</th>
                <th scope="col">เผยแพร่ต้นทาง</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.source_file_id}>
                  <td>{f.source_id}</td>
                  <th scope="row">
                    {f.original_filename}
                    <span className="exact">
                      {f.stored_path} · SHA-256 {f.sha256}
                    </span>
                  </th>
                  <td>
                    {f.fiscal_year} {f.budget_stage}
                  </td>
                  <td>{f.published_at ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="glossary-heading">
        <h2 id="glossary-heading">คำอธิบายศัพท์</h2>
        <p>
          ตรวจแล้ว {glossary.APPROVED ?? 0} · ร่าง {glossary.DRAFT ?? 0} · รอแหล่งอ้างอิง {glossary.NEEDS_SOURCE ?? 0}
          <span className="exact">
            เว็บสาธารณะแสดงเฉพาะคำที่ตรวจแล้ว แก้ไขที่ data/glossary/glossary_th.csv แล้วรัน load-glossary
          </span>
        </p>
      </section>
    </>
  );
}
