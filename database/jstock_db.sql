-- =====================================================================
-- J-Stock — ระบบบริหารสต็อกและออกบิล (บริษัท เจริญทรัพย์มั่งคั่ง จำกัด (สำนักงานใหญ่) จ.ภูเก็ต)
-- หมวดธุรกิจ: เครื่องเขียนและอุปกรณ์ในห้องเรียน
-- ฐานข้อมูล: jstock_db (MySQL / MariaDB, 10 ตาราง, InnoDB, utf8mb4_unicode_ci)
-- หน่วยตัดสต็อกหลัก: แพ็ค | รหัสสินค้า: JST-101 ถึง JST-110
--
-- บัญชีผู้ใช้เริ่มต้น (รหัสผ่านทุกบทบาท: 1234):
--   - admin      (กิตติศักดิ์ วัฒนากูล)   -> role: admin
--   - sales      (พิมพ์ชนก สุวรรณรัตน์)    -> role: sales
--   - account    (วารุณี จันทร์เพ็ญ)       -> role: account
--   - warehouse  (ณัฐพล ศรีสุนทร)          -> role: warehouse
--
-- การนำเข้า (ตัวอย่าง):
--   mysql -u root -p --default-character-set=utf8mb4 < database/jstock_db.sql
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `jstock_db`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `jstock_db`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `goods_receipts`;
DROP TABLE IF EXISTS `purchase_orders`;
DROP TABLE IF EXISTS `receipts`;
DROP TABLE IF EXISTS `delivery_notes`;
DROP TABLE IF EXISTS `sales_orders`;
DROP TABLE IF EXISTS `quotations`;
DROP TABLE IF EXISTS `products`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `customers`;
DROP TABLE IF EXISTS `users`;

-- ---------------------------------------------------------------------
-- 1. users — บัญชีผู้ใช้งานและบทบาท (4 บทบาท)
-- ---------------------------------------------------------------------
CREATE TABLE `users` (
  `id` VARCHAR(20) NOT NULL,
  `username` VARCHAR(100) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'sales', 'account', 'warehouse') NOT NULL DEFAULT 'sales',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username_role` (`username`, `role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. categories — หมวดหมู่สินค้า
-- ---------------------------------------------------------------------
CREATE TABLE `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. products — รายการสินค้าเครื่องเขียนและอุปกรณ์ในห้องเรียน (หน่วย "แพ็ค")
-- ---------------------------------------------------------------------
CREATE TABLE `products` (
  `id` VARCHAR(20) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `category_id` INT UNSIGNED NOT NULL,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'แพ็ค',
  `stock` INT NOT NULL DEFAULT 0,
  `exported` INT NOT NULL DEFAULT 0,
  `price` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_products_category` (`category_id`),
  CONSTRAINT `fk_products_category`
    FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. customers — ฐานข้อมูลลูกค้าและโปรไฟล์ภาษี VAT
-- ---------------------------------------------------------------------
CREATE TABLE `customers` (
  `id` VARCHAR(20) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `vat_type` ENUM('Exclude 7%', 'Include 7%', 'No VAT') NOT NULL DEFAULT 'Exclude 7%',
  `tax_id` VARCHAR(30) NOT NULL DEFAULT '',
  `phone` VARCHAR(50) NOT NULL DEFAULT '-',
  `address` VARCHAR(255) NOT NULL DEFAULT '',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. quotations — ใบเสนอราคา (QT)
-- ---------------------------------------------------------------------
CREATE TABLE `quotations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `quotation_no` VARCHAR(40) NOT NULL,
  `customer_id` VARCHAR(20) NOT NULL,
  `sales_user_id` VARCHAR(20) NULL,
  `subtotal` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `grand_total` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `status` VARCHAR(40) NOT NULL DEFAULT 'รอลูกค้ายืนยัน',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_quotations_no` (`quotation_no`),
  KEY `idx_quotations_customer` (`customer_id`),
  KEY `idx_quotations_user` (`sales_user_id`),
  CONSTRAINT `fk_quotations_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_quotations_user`
    FOREIGN KEY (`sales_user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. sales_orders — ใบแจ้งหนี้ / ออเดอร์ขาย (INV)
-- ---------------------------------------------------------------------
CREATE TABLE `sales_orders` (
  `id` VARCHAR(40) NOT NULL,
  `order_date` DATE NOT NULL,
  `customer_id` VARCHAR(20) NOT NULL,
  `product_id` VARCHAR(20) NOT NULL,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'แพ็ค',
  `ordered_qty` INT NOT NULL,
  `delivered_qty` INT NOT NULL DEFAULT 0,
  `shortage_qty` INT NOT NULL DEFAULT 0,
  `unit_price` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `subtotal` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `vat_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `grand_total` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `payment_plan` ENUM('full', 'split2', 'split3') NOT NULL DEFAULT 'full',
  `total_terms` INT NOT NULL DEFAULT 1,
  `paid_installments` INT NOT NULL DEFAULT 0,
  `paid_so_far` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `remaining_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `delivery_status` VARCHAR(40) NOT NULL DEFAULT 'ส่งครบแล้ว',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sales_orders_date` (`order_date`),
  KEY `idx_sales_orders_customer` (`customer_id`),
  KEY `idx_sales_orders_product` (`product_id`),
  CONSTRAINT `fk_sales_orders_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_sales_orders_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. delivery_notes — ใบส่งของ (DO)
-- ---------------------------------------------------------------------
CREATE TABLE `delivery_notes` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `delivery_no` VARCHAR(40) NOT NULL,
  `order_id` VARCHAR(40) NOT NULL,
  `product_id` VARCHAR(20) NOT NULL,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'แพ็ค',
  `ordered_qty` INT NOT NULL,
  `delivered_qty` INT NOT NULL,
  `shortage_qty` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(40) NOT NULL DEFAULT 'ส่งครบแล้ว',
  `issued_date` DATE NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_delivery_no` (`delivery_no`),
  KEY `idx_delivery_order` (`order_id`),
  KEY `idx_delivery_product` (`product_id`),
  CONSTRAINT `fk_delivery_order`
    FOREIGN KEY (`order_id`) REFERENCES `sales_orders` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_delivery_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. receipts — ใบเสร็จรับเงิน (RC)
-- ---------------------------------------------------------------------
CREATE TABLE `receipts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `receipt_no` VARCHAR(40) NOT NULL,
  `order_id` VARCHAR(40) NOT NULL,
  `term_number` INT NOT NULL DEFAULT 1,
  `amount` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `paid_date` DATE NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_receipt_no` (`receipt_no`),
  KEY `idx_receipts_order` (`order_id`),
  CONSTRAINT `fk_receipts_order`
    FOREIGN KEY (`order_id`) REFERENCES `sales_orders` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. purchase_orders — ใบสั่งซื้อเข้าคลัง (PO)
-- ---------------------------------------------------------------------
CREATE TABLE `purchase_orders` (
  `po_no` VARCHAR(40) NOT NULL,
  `supplier` VARCHAR(200) NOT NULL,
  `product_id` VARCHAR(20) NOT NULL,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'แพ็ค',
  `ordered_qty` INT NOT NULL,
  `unit_cost` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  `status` VARCHAR(40) NOT NULL DEFAULT 'รอตรวจรับสินค้า',
  `invoice_ref` VARCHAR(80) NOT NULL DEFAULT '',
  `received_qty` INT NOT NULL DEFAULT 0,
  `received_by` VARCHAR(100) NOT NULL DEFAULT '',
  `received_date` DATE NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`po_no`),
  KEY `idx_po_product` (`product_id`),
  CONSTRAINT `fk_po_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. goods_receipts — บันทึกตรวจรับสินค้าเข้าคลัง (GR)
-- ---------------------------------------------------------------------
CREATE TABLE `goods_receipts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `gr_no` VARCHAR(40) NOT NULL,
  `po_no` VARCHAR(40) NOT NULL,
  `product_id` VARCHAR(20) NOT NULL,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'แพ็ค',
  `invoice_ref` VARCHAR(80) NOT NULL DEFAULT '',
  `received_qty` INT NOT NULL,
  `verified` TINYINT(1) NOT NULL DEFAULT 1,
  `received_by` VARCHAR(100) NOT NULL DEFAULT '',
  `received_date` DATE NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gr_no` (`gr_no`),
  KEY `idx_gr_po` (`po_no`),
  KEY `idx_gr_product` (`product_id`),
  CONSTRAINT `fk_gr_po`
    FOREIGN KEY (`po_no`) REFERENCES `purchase_orders` (`po_no`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_gr_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- ข้อมูลตัวอย่างหมวด "เครื่องเขียนและอุปกรณ์ในห้องเรียน" — ตรงกับ frontend/src/data/mockData.js
-- =====================================================================

-- พนักงาน 4 บทบาท (รหัสผ่านทุกบัญชี: 1234 เข้ารหัสแบบ PBKDF2-SHA256)
INSERT INTO `users` (`id`, `username`, `password_hash`, `role`, `active`) VALUES
  ('U501', 'admin',     'pbkdf2_sha256$100000$jstock_v2_salt_2026$5931316fa2f107cd586c92b0396efdee83364ffd16b9d3a0266d2efe62a94aba', 'admin',     1), -- กิตติศักดิ์ วัฒนากูล
  ('U502', 'sales',     'pbkdf2_sha256$100000$jstock_v2_salt_2026$5931316fa2f107cd586c92b0396efdee83364ffd16b9d3a0266d2efe62a94aba', 'sales',     1), -- พิมพ์ชนก สุวรรณรัตน์
  ('U503', 'account',   'pbkdf2_sha256$100000$jstock_v2_salt_2026$5931316fa2f107cd586c92b0396efdee83364ffd16b9d3a0266d2efe62a94aba', 'account',   1), -- วารุณี จันทร์เพ็ญ
  ('U504', 'warehouse', 'pbkdf2_sha256$100000$jstock_v2_salt_2026$5931316fa2f107cd586c92b0396efdee83364ffd16b9d3a0266d2efe62a94aba', 'warehouse', 1); -- ณัฐพล ศรีสุนทร

-- หมวดหมู่สินค้า (5 หมวดหมู่)
INSERT INTO `categories` (`id`, `name`) VALUES
  (1, 'กระดาษ'),
  (2, 'อุปกรณ์หน้าชั้นเรียน'),
  (3, 'เครื่องเขียน'),
  (4, 'สมุดและแฟ้ม'),
  (5, 'อุปกรณ์ในห้องเรียน');

-- รายการสินค้าเครื่องเขียนและอุปกรณ์ในห้องเรียน (10 รายการ JST-101 ถึง JST-110 หน่วย: แพ็ค)
INSERT INTO `products` (`id`, `name`, `category_id`, `unit`, `stock`, `exported`, `price`) VALUES
  ('JST-101', 'กระดาษถ่ายเอกสาร A4 70 แกรม (แพ็ค 5 รีม)',                 1, 'แพ็ค',  80, 142, 520.00),
  ('JST-102', 'ปากกาไวท์บอร์ดชนิดเติมหมึกได้ คละสี (แพ็ค 12 ด้าม)',        2, 'แพ็ค',  65, 118, 280.00),
  ('JST-103', 'แปรงลบกระดานไวท์บอร์ดแม่เหล็ก (แพ็ค 6 ชิ้น)',               2, 'แพ็ค',  45,  76, 210.00),
  ('JST-104', 'ปากกาลูกลื่นเจล 0.5 มม. หมึกน้ำเงิน (แพ็ค 24 ด้าม)',        3, 'แพ็ค', 120, 235, 195.00),
  ('JST-105', 'ดินสอไม้ 2B เหลาพร้อมใช้ (แพ็ค 50 แท่ง)',                   3, 'แพ็ค',  90, 198, 175.00),
  ('JST-106', 'ยางลบดินสอไร้ฝุ่น (แพ็ค 30 ก้อน)',                         3, 'แพ็ค',  75, 164, 145.00),
  ('JST-107', 'สมุดรายงานมีเส้น A4 70 แกรม (แพ็ค 10 เล่ม)',                4, 'แพ็ค',  85, 152, 230.00),
  ('JST-108', 'แฟ้มสันรูดพลาสติก A4 คละสี (แพ็ค 20 เล่ม)',                 4, 'แพ็ค',  70, 129, 180.00),
  ('JST-109', 'ปากกาไฮไลต์สีพาสเทล 6 สี (แพ็ค 12 ด้าม)',                   3, 'แพ็ค',  55,  94, 260.00),
  ('JST-110', 'ไม้บรรทัดอะคริลิกใส 30 ซม. (แพ็ค 24 อัน)',                  5, 'แพ็ค',  60, 108, 160.00);

-- ลูกค้าธุรกิจเครื่องเขียน / การศึกษา / สำนักงานในภูเก็ต (6 ราย พร้อมที่อยู่จริงในภูเก็ตและเลขผู้เสียภาษี 13 หลัก)
INSERT INTO `customers` (`id`, `name`, `vat_type`, `tax_id`, `phone`, `address`) VALUES
  ('C301', 'ร้านสหกรณ์โรงเรียนภูเก็ตวิทยา',                'Exclude 7%', '0835561042189', '076-214-830', '215 ถนนเยาวราช ตำบลตลาดใหญ่ อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000'),
  ('C302', 'สถาบันกวดวิชาอันดามันอะคาเดมี',                'No VAT',     '0833562019475', '076-355-419', '88/14 ถนนพังงา ตำบลตลาดใหญ่ อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000'),
  ('C303', 'วิทยาลัยเทคโนโลยีและการจัดการภูเก็ต',          'Include 7%', '0835563078412', '076-248-902', '54/6 ถนนวิชิตสงคราม ตำบลวิชิต อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000'),
  ('C304', 'บจก. กะทู้ ออฟฟิศ แอนด์ เอ็ดดูเคชั่น ซัพพลาย', 'Exclude 7%', '0835564015926', '076-321-654', '119/22 ถนนพระภูเก็ตแก้ว ตำบลกะทู้ อำเภอกะทู้ จังหวัดภูเก็ต 83120'),
  ('C305', 'โรงเรียนอนุบาลและประถมศึกษาถลางพัฒนา',          'No VAT',     '0833565028314', '076-311-740', '302 หมู่ 1 ถนนเทพกระษัตรี ตำบลเทพกระษัตรี อำเภอถลาง จังหวัดภูเก็ต 83110'),
  ('C306', 'สำนักงานบัญชีและกฎหมาย ภูเก็ตทาวน์ จำกัด',      'Include 7%', '0835566093204', '076-226-518', '67/3 ถนนดีบุก ตำบลตลาดเหนือ อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83000');

-- ใบเสนอราคา QT (2 รายการ — ใช้สินค้า JST-101 และ JST-102)
INSERT INTO `quotations` (`quotation_no`, `customer_id`, `sales_user_id`, `subtotal`, `vat_amount`, `grand_total`, `status`, `created_at`) VALUES
  ('QT-2612-001', 'C301', 'U502', 10400.00, 728.00, 11128.00, 'อนุมัติแล้ว',    '2026-12-03 09:30:00'),
  ('QT-2612-002', 'C302', 'U502',  4200.00,   0.00,  4200.00, 'รอลูกค้ายืนยัน', '2026-12-11 14:15:00');

-- ใบแจ้งหนี้ / ออเดอร์ขาย INV (6 รายการ ครอบคลุมปี 2025–2026 ใช้รหัส JST-101 ถึง JST-108)
INSERT INTO `sales_orders` (
  `id`, `order_date`, `customer_id`, `product_id`, `unit`,
  `ordered_qty`, `delivered_qty`, `shortage_qty`, `unit_price`,
  `subtotal`, `vat_amount`, `grand_total`,
  `payment_plan`, `total_terms`, `paid_installments`,
  `paid_so_far`, `remaining_balance`, `delivery_status`
) VALUES
  ('INV-2510-0301', '2025-10-15', 'C301', 'JST-101', 'แพ็ค', 15, 15,  0, 520.00, 7800.00, 546.00, 8346.00, 'full',   1, 1, 8346.00,    0.00, 'ส่งครบแล้ว'),
  ('INV-2511-0302', '2025-11-20', 'C303', 'JST-104', 'แพ็ค', 40, 40,  0, 195.00, 7800.00, 510.28, 7800.00, 'full',   1, 1, 7800.00,    0.00, 'ส่งครบแล้ว'),
  ('INV-2512-0303', '2025-12-09', 'C306', 'JST-107', 'แพ็ค', 30, 30,  0, 230.00, 6900.00, 451.40, 6900.00, 'full',   1, 1, 6900.00,    0.00, 'ส่งครบแล้ว'),
  ('INV-2610-0401', '2026-10-12', 'C301', 'JST-102', 'แพ็ค', 25, 25,  0, 280.00, 7000.00, 490.00, 7490.00, 'split2', 2, 1, 4000.00, 3490.00, 'ส่งครบแล้ว'),
  ('INV-2611-0402', '2026-11-18', 'C305', 'JST-105', 'แพ็ค', 50, 38, 12, 175.00, 8750.00,   0.00, 8750.00, 'split2', 2, 1, 4500.00, 4250.00, 'ค้างส่งบางส่วน'),
  ('INV-2612-0403', '2026-12-06', 'C304', 'JST-108', 'แพ็ค', 40, 40,  0, 180.00, 7200.00, 504.00, 7704.00, 'split3', 3, 2, 5000.00, 2704.00, 'ส่งครบแล้ว');

-- ใบส่งของ DO (6 รายการ ตรงกับ sales_orders)
INSERT INTO `delivery_notes` (`delivery_no`, `order_id`, `product_id`, `unit`, `ordered_qty`, `delivered_qty`, `shortage_qty`, `status`, `issued_date`) VALUES
  ('DO-2510-0301', 'INV-2510-0301', 'JST-101', 'แพ็ค', 15, 15,  0, 'ส่งครบแล้ว',     '2025-10-15'),
  ('DO-2511-0302', 'INV-2511-0302', 'JST-104', 'แพ็ค', 40, 40,  0, 'ส่งครบแล้ว',     '2025-11-20'),
  ('DO-2512-0303', 'INV-2512-0303', 'JST-107', 'แพ็ค', 30, 30,  0, 'ส่งครบแล้ว',     '2025-12-09'),
  ('DO-2610-0401', 'INV-2610-0401', 'JST-102', 'แพ็ค', 25, 25,  0, 'ส่งครบแล้ว',     '2026-10-12'),
  ('DO-2611-0402', 'INV-2611-0402', 'JST-105', 'แพ็ค', 50, 38, 12, 'ค้างส่งบางส่วน', '2026-11-18'),
  ('DO-2612-0403', 'INV-2612-0403', 'JST-108', 'แพ็ค', 40, 40,  0, 'ส่งครบแล้ว',     '2026-12-06');

-- ใบเสร็จรับเงิน RC (7 รายการ ยอดรวมตรงกับ paid_so_far ของแต่ละบิล)
INSERT INTO `receipts` (`receipt_no`, `order_id`, `term_number`, `amount`, `paid_date`) VALUES
  ('RC-3001', 'INV-2510-0301', 1, 8346.00, '2025-10-15'),
  ('RC-3002', 'INV-2511-0302', 1, 7800.00, '2025-11-20'),
  ('RC-3003', 'INV-2512-0303', 1, 6900.00, '2025-12-09'),
  ('RC-3004', 'INV-2610-0401', 1, 4000.00, '2026-10-12'),
  ('RC-3005', 'INV-2611-0402', 1, 4500.00, '2026-11-18'),
  ('RC-3006', 'INV-2612-0403', 1, 3000.00, '2026-12-06'),
  ('RC-3007', 'INV-2612-0403', 2, 2000.00, '2026-12-14');

-- ใบสั่งซื้อเข้าคลัง PO (3 รายการ — ซัพพลายเออร์เครื่องเขียนในภูเก็ต)
INSERT INTO `purchase_orders` (
  `po_no`, `supplier`, `product_id`, `unit`, `ordered_qty`, `unit_cost`,
  `status`, `invoice_ref`, `received_qty`, `received_by`, `received_date`
) VALUES
  ('PO-2026-201', 'บจก. อันดามัน สเตชันเนอรี่ กรุ๊ป',  'JST-103', 'แพ็ค', 30, 155.00, 'รอตรวจรับสินค้า', '',            0,  '',          NULL),
  ('PO-2026-202', 'หจก. ภูเก็ต เปเปอร์ แอนด์ ออฟฟิศ',  'JST-109', 'แพ็ค', 40, 190.00, 'รอตรวจรับสินค้า', '',            0,  '',          NULL),
  ('PO-2026-203', 'บจก. ทักษิณ เครื่องเขียนศึกษา จำกัด', 'JST-108', 'แพ็ค', 35, 130.00, 'รับสินค้าแล้ว',    'PKT-ST-4410', 35, 'warehouse', '2026-12-02');

-- บันทึกตรวจรับสินค้าเข้าคลัง GR (1 รายการ)
INSERT INTO `goods_receipts` (`gr_no`, `po_no`, `product_id`, `unit`, `invoice_ref`, `received_qty`, `verified`, `received_by`, `received_date`) VALUES
  ('GR-2026-201', 'PO-2026-203', 'JST-108', 'แพ็ค', 'PKT-ST-4410', 35, 1, 'warehouse', '2026-12-02');
