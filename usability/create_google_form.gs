/**
 * Creates the OpenState usability test as a Google Form (docs/Usability Test Kit.md).
 *
 * How to use:
 *   1. Open https://script.google.com and create a new project.
 *   2. Replace the editor contents with this file and press Run on
 *      createOpenStateUsabilityForm. Approve the permissions with your own
 *      Google account (the script only creates a form in your Drive).
 *   3. Open View > Logs (or Execution log) for the link to send to testers
 *      and the link to edit the form.
 *
 * The form does not collect e-mail addresses or real names and records no
 * audio or video. Question titles start with the task code (UT-01 ...) so
 * usability/grade_responses.py can find them in the exported CSV; do not
 * change those codes.
 */
const SITE_URL = "https://open-state-tau.vercel.app";

function createOpenStateUsabilityForm() {
  const form = FormApp.create("ทดสอบการใช้งานเว็บไซต์เปิดรัฐ (OpenState)");
  form
    .setDescription(
      "ขอบคุณที่มาช่วยทดสอบ เราไม่ได้ทดสอบคุณ แต่ทดสอบเว็บไซต์ ถ้าหาไม่เจอแปลว่าเว็บยังออกแบบไม่ดีพอ ไม่ใช่ความผิดของคุณ\n\n" +
        "ใช้เวลาประมาณ 15–20 นาที แบบฟอร์มนี้ไม่เก็บชื่อ อีเมล เสียง หรือวิดีโอ คำตอบใช้เพื่อปรับปรุงเว็บไซต์เท่านั้น\n\n" +
        "เว็บไซต์ที่ใช้ทดสอบ: " + SITE_URL,
    )
    .setCollectEmail(false)
    .setLimitOneResponsePerUser(false)
    .setProgressBar(true)
    .setShowLinkToRespondAgain(false)
    .setConfirmationMessage("ขอบคุณมากครับ/ค่ะ คำตอบของคุณช่วยให้เว็บไซต์เข้าใจง่ายขึ้น");

  // --- Consent ---------------------------------------------------------------
  form
    .addMultipleChoiceItem()
    .setTitle("ความยินยอม")
    .setHelpText("คุณหยุดได้ทุกเมื่อโดยปิดหน้านี้ คำตอบจะถูกส่งเฉพาะเมื่อกดส่งในหน้าสุดท้าย")
    .setChoiceValues(["ยินยอมเข้าร่วมการทดสอบ"])
    .setRequired(true);

  // --- About you ---------------------------------------------------------------
  form.addPageBreakItem().setTitle("เกี่ยวกับคุณ");
  form
    .addMultipleChoiceItem()
    .setTitle("กลุ่มของคุณ")
    .setChoiceValues(["ประชาชนทั่วไป", "นักเรียนหรือนักศึกษา", "ผู้สื่อข่าวหรือนักวิจัย"])
    .showOtherOption(true)
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("อุปกรณ์ที่ใช้ทำแบบทดสอบนี้")
    .setChoiceValues(["มือถือ", "คอมพิวเตอร์", "แท็บเล็ต"])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("เคยเปิดเว็บไซต์เปิดรัฐมาก่อนไหม")
    .setChoiceValues(["ไม่เคย", "เคย"])
    .setRequired(true);

  // --- Tasks ----------------------------------------------------------------------
  form
    .addPageBreakItem()
    .setTitle("งานที่ให้ลองทำ")
    .setHelpText(
      "เปิดเว็บไซต์ " + SITE_URL + " ในอีกแท็บหนึ่ง แล้วตอบทีละข้อ\n" +
        "ทุกข้อให้เริ่มจากหน้าแรกของเว็บ ลองหาคำตอบด้วยตัวเองโดยไม่ค้นจาก Google และไม่ถามคนอื่น\n" +
        "ถ้าหาไม่เจอ ตอบว่า \"หาไม่เจอ\" ได้ ข้อมูลส่วนนี้มีค่ามาก",
    );

  addTask_(form, "UT-01", "งบประมาณรายจ่ายทั้งประเทศ ปี 2570 มีเท่าไร (ใส่ตัวเลขพร้อมหน่วย)", "short");
  addTask_(form, "UT-02", "กระทรวงศึกษาธิการได้งบประมาณกี่เปอร์เซ็นต์ของทั้งหมด", "short");
  // UT-03 has two answers; its time/help questions follow the second one.
  addTask_(form, "UT-03a", "กรมทางหลวงได้งบประมาณเท่าไร", "short", true);
  addTask_(form, "UT-03b", "แผนงานไหนของกรมทางหลวงได้งบประมาณมากที่สุด (พิมพ์ชื่อแผนงาน)", "short");
  addTask_(form, "UT-04", "ตัวเลขบนเว็บนี้มาจากเอกสารของหน่วยงานไหน และเอกสารชื่ออะไร", "paragraph");
  addTask_(form, "UT-05", "คำว่า \"งบกลาง\" หมายถึงอะไร (อธิบายด้วยคำของคุณเอง)", "paragraph");

  form
    .addMultipleChoiceItem()
    .setTitle("UT-06 ตัวเลขงบประมาณบนเว็บนี้หมายถึงอะไร")
    .setChoiceValues([
      "เงินที่รัฐจ่ายหรือใช้ไปแล้วจริง",
      "วงเงินที่ได้รับอนุมัติให้ใช้ได้",
      "รายได้ที่รัฐเก็บได้",
      "ไม่แน่ใจ",
    ])
    .setRequired(true);
  addTaskFollowUp_(form, "UT-06");

  // --- After the tasks -------------------------------------------------------------
  form.addPageBreakItem().setTitle("ความเห็นหลังทดสอบ");
  form
    .addScaleItem()
    .setTitle("Q1 ใช้งานเว็บนี้ง่ายแค่ไหน")
    .setBounds(1, 5)
    .setLabels("ยากมาก", "ง่ายมาก")
    .setRequired(true);
  form
    .addScaleItem()
    .setTitle("Q2 ชอบหน้าตาของเว็บนี้แค่ไหน")
    .setBounds(1, 5)
    .setLabels("ไม่ชอบเลย", "ชอบมาก")
    .setRequired(true);
  form.addParagraphTextItem().setTitle("Q3 ตรงไหนที่สับสนหรือหาไม่เจอที่สุด");
  form.addParagraphTextItem().setTitle("Q4 อยากให้เว็บนี้มีอะไรเพิ่ม");
  form.addParagraphTextItem().setTitle("Q5 ถ้ามีเว็บนี้จริง คุณจะใช้ไหม ใช้ทำอะไร");

  Logger.log("ลิงก์สำหรับผู้ทดสอบ: " + form.getPublishedUrl());
  Logger.log("ลิงก์แก้ไขแบบฟอร์ม: " + form.getEditUrl());
}

/** A task question, then how long it took and whether anyone helped. */
function addTask_(form, code, question, kind, skipFollowUp) {
  const title = code + " " + question;
  const item = kind === "paragraph" ? form.addParagraphTextItem() : form.addTextItem();
  item.setTitle(title).setHelpText("ถ้าหาไม่เจอ พิมพ์ว่า หาไม่เจอ").setRequired(true);
  if (!skipFollowUp) {
    addTaskFollowUp_(form, code.replace(/[ab]$/, ""));
  }
}

function addTaskFollowUp_(form, code) {
  form
    .addMultipleChoiceItem()
    .setTitle(code + " ใช้เวลาประมาณเท่าไร")
    .setChoiceValues(["ไม่ถึง 1 นาที", "1–3 นาที", "มากกว่า 3 นาที", "หาไม่เจอ / ยอมแพ้"])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle(code + " ต้องให้คนอื่นช่วย หรือค้นจากที่อื่นไหม")
    .setChoiceValues(["ไม่ต้อง ทำเองได้", "ต้องให้ช่วย / ค้นจากที่อื่น"])
    .setRequired(true);
}
