import Link from "next/link";
import { notFound } from "next/navigation";

import { getAdminRun } from "@/lib/admin";
import { formatBaht, formatThaiDate, parseAmount } from "@/lib/format";

export default async function AdminRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) {
    notFound();
  }
  const found = await getAdminRun(Number(id));
  if (!found) {
    notFound();
  }
  const { run, rules } = found;
  return (
    <>
      <p>
        <Link href="/admin">« กลับไปหน้าสถานะ</Link>
      </p>
      <h1>การนำเข้าครั้งที่ {run.importRunId}</h1>
      <dl className="facts">
        <dt>ผล</dt>
        <dd>{run.status}</dd>
        <dt>ไฟล์</dt>
        <dd>{run.storedPath}</dd>
        <dt>ปี / สถานะเอกสาร</dt>
        <dd>
          {run.fiscalYear} {run.budgetStage}
        </dd>
        <dt>เริ่ม</dt>
        <dd>{formatThaiDate(run.startedAt, true)}</dd>
        <dt>จบ</dt>
        <dd>{run.finishedAt ? formatThaiDate(run.finishedAt, true) : "-"}</dd>
        <dt>รายการ</dt>
        <dd>{run.rowCount === null ? "-" : run.rowCount.toLocaleString("en-US")}</dd>
        <dt>ยอดรวม</dt>
        <dd>{run.totalAmount === null ? "-" : formatBaht(parseAmount(run.totalAmount))}</dd>
        <dt>รุ่นข้อมูล</dt>
        <dd>{run.datasetVersionId === null ? "ไม่ได้สร้าง" : `${run.datasetVersionId} (${run.versionStatus})`}</dd>
        <dt>เวอร์ชัน importer</dt>
        <dd>{run.importerVersion}</dd>
      </dl>
      {run.errorSummary ? <p className="amount-type">{run.errorSummary}</p> : null}

      <h2>ผลกฎตรวจสอบ</h2>
      <div className="table-scroll">
        <table className="share-table">
          <thead>
            <tr>
              <th scope="col">กฎ</th>
              <th scope="col">ระดับ</th>
              <th scope="col">ผล</th>
              <th scope="col">รายละเอียด</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.ruleId}>
                <th scope="row">{r.ruleId}</th>
                <td>{r.severity}</td>
                <td>{r.passed ? "ผ่าน" : r.severity === "ERROR" ? "ไม่ผ่าน" : "เตือน"}</td>
                <td>
                  <pre className="detail">{JSON.stringify(r.detail, null, 2)}</pre>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rules.length === 0 ? <p>ไม่มีผลกฎตรวจสอบ (การนำเข้าล้มเหลวก่อนตรวจ หรือยังไม่จบ)</p> : null}
    </>
  );
}
