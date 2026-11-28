import type { Metadata } from "next";
import Link from "next/link";

import { Header, SourceBlock, STAGE_LABEL, UnavailableView } from "@/components/site";
import { getControlTotals, getPublishedVersion } from "@/lib/data";
import { load, UNAVAILABLE } from "@/lib/load";
import { formatBaht, parseAmount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "ข้อมูลและวิธีการ — เปิดรัฐ (OpenState)" };

const SCOPE_LABEL = { TOTAL: "ยอดรวม", BUDGET_GROUP: "กลุ่มงบประมาณ", MINISTRY: "กระทรวง" } as const;

export default async function AboutDataPage() {
  const loaded = await load(async () => {
    const version = await getPublishedVersion();
    return { version, controls: version ? await getControlTotals(version.datasetVersionId) : [] };
  });
  if (loaded === UNAVAILABLE) {
    return <UnavailableView />;
  }
  const { version, controls } = loaded;

  return (
    <main className="page prose">
      <Header />
      <h1>ข้อมูลและวิธีการ</h1>

      <section aria-labelledby="meaning-heading">
        <h2 id="meaning-heading">ตัวเลขในเว็บนี้หมายถึงอะไร</h2>
        <ul>
          <li>
            ทุกตัวเลขคือ<strong>วงเงินงบประมาณรายจ่ายที่ได้รับอนุมัติ</strong>
            {version ? ` ${STAGE_LABEL[version.budgetStage]}ประจำปีงบประมาณ พ.ศ. ${version.fiscalYear}` : ""} หน่วยเป็นบาท
          </li>
          <li>
            วงเงินคือจำนวนสูงสุดที่หน่วยงานได้รับอนุญาตให้ใช้จ่ายหรือทำข้อผูกพัน <strong>ไม่ใช่เงินที่เบิกจ่ายไปแล้ว</strong>{" "}
            เว็บนี้ยังไม่มีข้อมูลการเบิกจ่ายจริง
          </li>
          <li>ตัวเลขมาจากไฟล์ของสำนักงบประมาณโดยตรง ไม่มีการประมาณหรือเติมค่าที่ขาด</li>
        </ul>
      </section>

      <section aria-labelledby="structure-heading">
        <h2 id="structure-heading">โครงสร้างข้อมูล</h2>
        <p>
          ข้อมูลแบ่งเป็น 6 ระดับ: กระทรวง → หน่วยงาน → แผนงาน → ผลผลิต/โครงการ → กิจกรรม → รายการ
          ยอดของแต่ละระดับคือผลรวมของรายการทั้งหมดที่อยู่ข้างใต้
        </p>
        <ul>
          <li>
            ไฟล์ต้นทางมีรหัสเฉพาะระดับกระทรวงและหน่วยงาน ระดับแผนงานลงไปไม่มีรหัส จึงจัดกลุ่มตามชื่อที่อยู่ใต้หน่วยงานเดียวกัน
          </li>
          <li>
            รหัสหน่วยงาน 80808 ใช้ร่วมกันสำหรับกองทุนหลายกองทุน (29 กองทุนในปี 2570) เว็บนี้แยกแต่ละกองทุนตามชื่อ
            เพื่อไม่ให้ยอดของกองทุนต่าง ๆ ถูกรวมเป็นหน่วยงานเดียว
          </li>
          <li>
            รหัสกระทรวง 80000 ปรากฏในไฟล์ด้วยชื่อ 2 แบบ เว็บนี้ใช้ชื่อ “ทุนหมุนเวียน” ตามเอกสารงบประมาณฉบับที่ 1
          </li>
          <li>
            ชื่อต่าง ๆ ถูกปรับเฉพาะช่องว่างที่เกินมา (ช่องว่างหัวท้ายและช่องว่างซ้อน) โดยไม่แก้ตัวสะกด และระบบเก็บค่าเดิมไว้ตรวจสอบ
          </li>
          <li>
            รายการที่ชื่อและประเภทเหมือนกันแต่จำนวนเงินต่างกันเป็นรายการแยกกันจริงในไฟล์ต้นทาง ระบบจึงไม่รวมหรือตัดทิ้ง
          </li>
          <li>ทุกรายการบอก “แถวในไฟล์” เพื่อให้เปิดตรวจกับไฟล์ Excel ต้นทางได้</li>
        </ul>
      </section>

      <section aria-labelledby="share-heading">
        <h2 id="share-heading">วิธีคำนวณสัดส่วน</h2>
        <p>สัดส่วน (%) = จำนวนเงินของหมวดหมู่ ÷ จำนวนเงินของฐานที่เทียบ × 100</p>
        <ul>
          <li>
            แต่ละหน้าบอกว่าเทียบกับฐานใด เช่น “สัดส่วนในงบประมาณทั้งประเทศ” หรือ “สัดส่วนในกระทรวง”
          </li>
          <li>คำนวณจากจำนวนเงินเต็ม แล้วปัดเป็นทศนิยม 2 ตำแหน่งแบบปัดครึ่งขึ้น (0.125% แสดงเป็น 0.13%)</li>
          <li>
            เมื่อรวมสัดส่วนที่ปัดแล้ว อาจได้ไม่ใช่ 100.00% พอดี ระบบไม่ปรับตัวเลขให้รวมได้ 100% และแสดงหมายเหตุเมื่อเกิดกรณีนี้
          </li>
          <li>รายการที่เล็กมากอาจแสดงเป็น 0.00% ทั้งที่มีจำนวนเงิน เพราะน้อยกว่า 0.005% ของฐาน</li>
          <li>ถ้าฐานเป็นศูนย์ ระบบแสดงว่า “ไม่สามารถคำนวณสัดส่วนได้”</li>
        </ul>
      </section>

      <section aria-labelledby="check-heading">
        <h2 id="check-heading">การตรวจสอบก่อนเผยแพร่</h2>
        <p>
          ทุกครั้งที่นำเข้าไฟล์ ระบบตรวจกฎ 14 ข้อ เช่น หัวคอลัมน์ครบ ไม่มีช่องว่าง รหัสถูกรูปแบบ จำนวนเงินเป็นจำนวนเต็มบวก
          และผลรวมทุกระดับตรงกัน ถ้ากฎข้อใดไม่ผ่าน ข้อมูลรุ่นนั้นจะเผยแพร่ไม่ได้ และหน้าเว็บยังแสดงรุ่นเดิมต่อไป
        </p>
        <p>
          ยอดต่อไปนี้พิมพ์จากเอกสารทางการแยกต่างหาก แล้วใช้ตรวจว่าไฟล์ที่นำเข้ารวมได้ตรงทุกค่า
          ({controls.length.toLocaleString("en-US")} ค่า)
        </p>
        {controls.length > 0 ? (
          <div className="table-scroll">
            <table className="share-table">
              <caption>ยอดควบคุมจากเอกสารทางการที่ข้อมูลรุ่นนี้ต้องตรงทุกค่า</caption>
              <thead>
                <tr>
                  <th scope="col">ระดับ</th>
                  <th scope="col">รายการ</th>
                  <th scope="col" className="num">จำนวนเงิน</th>
                  <th scope="col">อ้างอิง</th>
                </tr>
              </thead>
              <tbody>
                {controls.map((c) => (
                  <tr key={`${c.scopeType}-${c.scopeKey ?? ""}`}>
                    <td>{SCOPE_LABEL[c.scopeType]}</td>
                    <th scope="row">{c.label}</th>
                    <td className="num">{formatBaht(parseAmount(c.amount))}</td>
                    <td>
                      <a href={c.referenceDownloadUrl} rel="noopener noreferrer">
                        {c.referenceNote}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="limits-heading">
        <h2 id="limits-heading">ข้อจำกัดของข้อมูล</h2>
        <ul>
          <li>
            ข้อมูลต้นทาง<strong>ไม่มีการจำแนกตามลักษณะงาน</strong> (เช่น การศึกษา สาธารณสุข การป้องกันประเทศ แบบข้ามหน่วยงาน)
            เว็บนี้จึงแสดงตามกระทรวงและหน่วยงานเท่านั้น งบของกระทรวงหนึ่งจึงไม่เท่ากับงบด้านนั้นทั้งประเทศ
          </li>
          <li>
            ประเภทรายจ่ายประจำ/รายจ่ายลงทุนของแต่ละรายการมาจากไฟล์ต้นทาง แต่ยอดรวมของสองประเภทนี้
            <strong>ยังไม่ได้เทียบกับเอกสารทางการ</strong>
          </li>
          <li>ตอนนี้มีข้อมูลปีงบประมาณเดียว ยังเปรียบเทียบข้ามปีหรือติดตามโครงการที่ใช้งบหลายปีไม่ได้</li>
          <li>ไม่มีข้อมูลการเบิกจ่ายจริง ผลการดำเนินงาน หรือการโอนงบระหว่างปี</li>
          <li>ชื่อหน่วยงานและรายการเป็นไปตามไฟล์ต้นทาง ซึ่งอาจย่อหรือสะกดต่างจากชื่อทางการในที่อื่น</li>
        </ul>
        <p>
          การแก้ไขตัวเลขทำได้ทางเดียว คือนำเข้าไฟล์รุ่นใหม่และตรวจผ่านกฎทั้งหมดอีกครั้ง ระบบไม่อนุญาตให้แก้ตัวเลขด้วยมือ
          และเก็บรุ่นเดิมไว้ทุกรุ่น
        </p>
      </section>

      {version ? <SourceBlock version={version} /> : <p>ยังไม่มีข้อมูลที่เผยแพร่</p>}

      <p>
        <Link href="/glossary">ดูคำอธิบายศัพท์</Link>
      </p>
    </main>
  );
}
