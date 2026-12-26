/**
 * หมายเหตุท้ายหน้าเว็บกลาง: เลขเรียงตามที่เจอครั้งแรกในหน้า (ref) แล้วพิมพ์รายการตามเลขนั้น
 * ตัวเลขมาจากค่าที่ระบบใช้คิดเงินจริง (ค่าบริการ ช่วงฟรี วันผ่อนผัน) แก้ในแอดมินแล้วหน้านี้เปลี่ยนตาม
 */
import { addMonths, feeForMonth, freeUntil, PLATFORM_TIERS } from "../lib/platform-fee.ts";
import { bkkMonth, thaiMonthShort } from "../lib/bkk-time.ts";
import { esc } from "./layout.ts";

export const PER_DAY = 20;
export const DISH = 60;
export const GP = 30;
/** ตรวจอัตรา GP ล่าสุดเมื่อ (แก้พร้อมตัวเลข GP) */
const GP_CHECKED = "27 ธ.ค. 2569";

export type Money = { ours: number; get: number; gpCut: number; gpGet: number; fee: number };
export function plate(): Money {
  const { fee } = feeForMonth(PER_DAY * 30, false);
  const ours = fee / (PER_DAY * 30);
  const gpCut = DISH * (GP / 100) * 1.07;
  return { fee, ours, get: DISH - ours, gpCut, gpGet: DISH - gpCut };
}
export const satang = (v: number) => Math.round(v * 100);
const year = (month: string) => Number(month.slice(0, 4)) + 543;

/** billing = แอดมินเปิดระบบคิดเงินอยู่ */
export type NoteCtx = { free: number; grace: number; now: number; billing: boolean };

const TEXT: Record<string, (c: NoteCtx) => string[]> = {
  free: ({ free, grace, now, billing }) => {
    const m = bkkMonth(now);
    const last = freeUntil(m, free)!;
    const paid = addMonths(last, 1);
    const bill = addMonths(paid, 1);
    const f = (x: string) => `${thaiMonthShort(x)} ${year(x)}`;
    return [
      ...(billing ? [] : ["<strong>ตอนนี้ยังไม่เริ่มเก็บค่าบริการจากทุกร้าน</strong> ก่อนเริ่มเก็บจะแจ้งในแอป เงื่อนไขด้านล่างใช้เมื่อเริ่มเก็บแล้ว"]),
      `<strong>ใช้ฟรี ${free} เดือน</strong> สำหรับร้านใหม่ทุกร้านที่ทีมงานอนุมัติ ไม่ต้องใส่โค้ด`,
      `นับเป็นเดือนเต็ม เริ่มเดือนถัดจากเดือนที่อนุมัติ และเดือนที่อนุมัติก็ไม่คิดค่าบริการ เช่น อนุมัติภายใน ${f(m)} ใช้ฟรีถึงสิ้นเดือน ${f(last)} เดือนแรกที่คิดค่าบริการคือ ${f(paid)} และบิลใบแรกออกวันที่ 1 ${f(bill)}`,
      "ได้หนึ่งครั้งต่อร้าน ถ้ามีโค้ดใช้ฟรีจากทีมงาน จะได้จำนวนเดือนที่มากกว่า ไม่นำมาบวกกัน",
      "ฟรีเฉพาะค่าบริการรายเดือน ไม่รวมโฆษณาในแอปที่ร้านเลือกซื้อเพิ่ม และค่าใช้จ่ายของร้านเอง เช่น คนส่งและค่าอินเทอร์เน็ต",
      `ก่อนหมดช่วงฟรีมีแจ้งเตือนในแอป หลังจากนั้นคิดเดือนละ ${PLATFORM_TIERS[0].fee} ถึง ${PLATFORM_TIERS.at(-1)!.fee} บาทตามจำนวนออเดอร์ที่สำเร็จในเดือนนั้น มีเวลาจ่าย ${grace} วัน ถ้าเลยกำหนด ร้านปิดรับออเดอร์ชั่วคราวจนกว่าจะจ่าย`,
      "เงื่อนไขของร้านที่สมัครใหม่อาจเปลี่ยนได้ ร้านที่อนุมัติไปแล้วใช้สิทธิ์เดิมจนครบ",
    ];
  },
  fee: () => {
    const p = plate();
    return [
      `<strong>ค่าบริการ ${satang(p.ours)} สตางค์ต่อออเดอร์</strong> คิดจากร้านที่ขายผ่านแอปวันละ ${PER_DAY} ออเดอร์ 30 วัน รวม ${PER_DAY * 30} ออเดอร์ ค่าบริการเดือนละ ${p.fee} บาท ถ้าขายน้อยหรือมากกว่านี้ ค่าเฉลี่ยต่อออเดอร์จะต่างไป`,
    ];
  },
  gp: () => {
    const p = plate();
    return [
      `<strong>แอปที่หัก GP ${GP}%</strong> คิดจากราคา ${DISH} บาท หักค่า GP ${GP}% และ VAT 7% ของค่า GP รวม ${p.gpCut.toFixed(2)} บาท เป็นอัตราทั่วไปที่เผยแพร่ในปี 2569 ตรวจเมื่อ ${GP_CHECKED}`,
      "แต่ละแอปและแต่ละช่วงมีอัตรา โปรโมชัน และเงื่อนไขต่างกัน แอปเหล่านั้นมีไรเดอร์และพื้นที่ให้บริการกว้างกว่า ส่วนกินแถวนี้ให้ร้านส่งเองหรือให้ลูกค้ามารับ ภาพนี้เทียบเฉพาะค่าที่แพลตฟอร์มหัก ไม่รวมค่าส่งและค่าโฆษณา",
    ];
  },
  direct: () => [
    "<strong>เงินเข้าบัญชีร้านโดยตรง</strong> ลูกค้าโอนพร้อมเพย์เข้าบัญชีที่ร้านตั้งไว้ กินแถวนี้ไม่ได้รับหรือถือเงินค่าอาหาร ร้านควรเช็กยอดในแอปธนาคารก่อนกดรับทุกครั้ง ระบบช่วยตรวจสลิปแต่ยืนยันแทนธนาคารไม่ได้",
  ],
  refund: () => [
    "<strong>คืนเงิน</strong> ร้านเป็นผู้โอนคืน ภายใน 24 ชั่วโมงหลังลูกค้ากรอกบัญชีรับเงินคืน ถ้าร้านกดรับออเดอร์แล้ว การยกเลิกขึ้นอยู่กับการตกลงกับร้าน แจ้งปัญหาออเดอร์ได้ภายใน 7 วันหลังออเดอร์สำเร็จ",
  ],
  ways: () => ["<strong>วิธีรับอาหาร</strong> แต่ละร้านเลือกเปิดเอง ร้านส่งมีระยะ ค่าส่ง และยอดขั้นต่ำที่ร้านกำหนด ซึ่งแสดงก่อนจ่ายเงินทุกครั้ง"],
  review: () => ["<strong>เวลาตรวจร้าน</strong> ปกติไม่เกิน 1 วันทำการเมื่อข้อมูลครบ ทีมงานอาจขอให้แก้ข้อมูลหรือไม่อนุมัติ โดยแจ้งเหตุผลในแอป"],
  soon: () => [
    "<strong>แอปบนสโตร์</strong> กำลังเตรียมส่งตรวจ วันเปิดให้ดาวน์โหลดขึ้นอยู่กับการอนุมัติของ App Store และ Google Play ความสามารถบางอย่างขึ้นกับรุ่นเครื่อง เช่น Dynamic Island มีเฉพาะ iPhone บางรุ่น",
  ],
  push: () => ["<strong>แจ้งเตือน</strong> ต้องอนุญาตในเครื่องก่อน บน iPhone ต้องเพิ่มเว็บลงหน้าจอโฮมก่อนจึงจะรับแจ้งเตือนจากเว็บได้"],
  pics: () => ["<strong>ภาพประกอบ</strong> ร้าน ราคา รีวิว และออเดอร์ในภาพหน้าจอเป็นตัวอย่าง ภาพอาหารเป็นภาพวาด"],
};

export function notebook(c: NoteCtx) {
  const used: string[] = [];
  return {
    ref(id: keyof typeof TEXT & string) {
      if (!TEXT[id]) throw new Error(`ไม่มีหมายเหตุ ${id}`);
      let n = used.indexOf(id) + 1;
      if (!n) n = used.push(id);
      return `<sup class="ref"><a href="#n-${id}" aria-label="หมายเหตุ ${n}">${n}</a></sup>`;
    },
    render(...always: string[]) {
      for (const id of always) if (!used.includes(id)) used.push(id);
      return `<section class="notes" id="notes" aria-labelledby="notes-h"><div class="wrap"><h2 id="notes-h">หมายเหตุ</h2><ol>${used
        .map((id) => {
          const [first, ...rest] = TEXT[id](c);
          return `<li id="n-${esc(id)}">${first}${rest.length ? `<ul>${rest.map((r) => `<li>${r}</li>`).join("")}</ul>` : ""}</li>`;
        })
        .join("")}</ol></div></section>`;
    },
  };
}
