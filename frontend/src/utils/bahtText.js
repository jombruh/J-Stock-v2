const THAI_NUMS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const THAI_UNITS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];

function readIntegerGroup(numStr) {
  let result = '';
  const digits = numStr.replace(/^0+/, '');
  if (!digits) return '';
  const len = digits.length;

  for (let i = 0; i < len; i += 1) {
    const d = Number(digits[i]);
    const pos = len - i - 1;
    if (d === 0) continue;

    if (pos === 0 && d === 1 && len > 1) {
      result += 'เอ็ด';
    } else if (pos === 1 && d === 2) {
      result += 'ยี่สิบ';
    } else if (pos === 1 && d === 1) {
      result += 'สิบ';
    } else {
      result += THAI_NUMS[d] + THAI_UNITS[pos];
    }
  }
  return result;
}

function readLargeInteger(num) {
  if (num === 0) return 'ศูนย์';
  const str = String(num);
  if (str.length <= 6) {
    return readIntegerGroup(str);
  }
  const head = str.slice(0, str.length - 6);
  const tail = str.slice(str.length - 6);
  return `${readLargeInteger(Number(head))}ล้าน${readIntegerGroup(tail)}`;
}

/**
 * Convert numeric amount into Thai Baht currency wording (e.g. แปดพันเก้าร้อยแปดสิบแปดบาทถ้วน)
 */
export function toBahtText(rawAmount) {
  const num = Number(rawAmount);
  if (!Number.isFinite(num)) return 'ศูนย์บาทถ้วน';

  const isNegative = num < 0;
  const fixed = Math.abs(num).toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const baht = Number(intPart);
  const satang = Number(decPart);

  let text = '';
  if (baht === 0 && satang === 0) {
    text = 'ศูนย์บาทถ้วน';
  } else {
    if (baht > 0) {
      text += `${readLargeInteger(baht)}บาท`;
    }
    if (satang === 0) {
      text += 'ถ้วน';
    } else {
      text += `${readIntegerGroup(String(satang))}สตางค์`;
    }
  }

  return isNegative ? `ลบ${text}` : text;
}
