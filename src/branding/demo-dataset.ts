/**
 * Demo dataset for the active brand.
 *
 * `npm run db:seed` (with SEED_DEMO_DATA not set to "false") inserts this
 * catalogue, these customers, suppliers and employees, so a fresh demo looks
 * like a real business instead of a generic sample.
 *
 * Replacing it for a new client means rewriting the arrays below and nothing
 * else. docs/presets/demo-template.ts holds an empty skeleton to fill in.
 *
 * Branches are not here: they live on `brand.company.branches` and are seeded
 * as warehouses by prisma/seed-prod.ts, because every instance needs its own.
 */

export interface DemoCategory {
  name: string;
  description: string;
}

export interface DemoProduct {
  sku: string;
  name: string;
  /** Must match a DemoCategory.name. */
  category: string;
  cost: number;
  price: number;
  stock: number;
}

export interface DemoCustomer {
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  creditLimit: number;
  balance: number;
}

export interface DemoSupplier {
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  balance: number;
}

export interface DemoEmployee {
  code: string;
  name: string;
  nationalId: string;
  /** Local part only. The domain comes from brand.demo.emailDomain. */
  emailLocal: string;
  phone: string;
  hireDate: string;
  /** Department code, seeded in prisma/seed-prod.ts (MGMT, FIN, SALES, LOG). */
  department: string;
  /** Position code, seeded in prisma/seed-prod.ts (GM, FM, ACC, SM, REP, WH_MGR, WH_KPR, LOG_SUP). */
  position: string;
  salary: number;
}

export interface DemoDataset {
  categories: DemoCategory[];
  products: DemoProduct[];
  customers: DemoCustomer[];
  suppliers: DemoSupplier[];
  employees: DemoEmployee[];
}

export const demoDataset: DemoDataset = {
  categories: [
    { name: "إلكترونيات وملحقات", description: "أجهزة إلكترونية وملحقات حاسوب وشواحن" },
    { name: "أدوات وقرطاسية مكتبية", description: "ورق، أقلام، وملفات حفظ ومستلزمات مكتبية" },
    { name: "مستلزمات التعبئة والتغليف", description: "كراتين، أشرطة لاصقة، وبلاستيك فقاعي" },
    { name: "شبكات وكابلات", description: "كابلات إنترنت، موصلات، ومحولات" },
  ],

  products: [
    // Electronics
    { sku: "EL-001", name: "شاحن هاتف سريع 65W Type-C", category: "إلكترونيات وملحقات", cost: 250, price: 390, stock: 150 },
    { sku: "EL-002", name: "كابل بيانات مجدول Type-C to Type-C 1m", category: "إلكترونيات وملحقات", cost: 45, price: 95, stock: 300 },
    { sku: "EL-003", name: "باور بانك 20,000 مللي أمبير بقوة 22.5W", category: "إلكترونيات وملحقات", cost: 450, price: 720, stock: 80 },
    { sku: "EL-004", name: "فأرة لاسلكية قابلة للشحن مريحة لليد", category: "إلكترونيات وملحقات", cost: 120, price: 210, stock: 120 },
    { sku: "EL-005", name: "لوحة مفاتيح ميكانيكية بإضاءة RGB", category: "إلكترونيات وملحقات", cost: 550, price: 850, stock: 45 },
    { sku: "EL-006", name: "سماعة رأس بلوتوث عازلة للضوضاء", category: "إلكترونيات وملحقات", cost: 650, price: 1100, stock: 60 },

    // Stationery
    { sku: "ST-001", name: "ورق تصوير A4 وزن 80 جرام (كرتونة 5 رزم)", category: "أدوات وقرطاسية مكتبية", cost: 680, price: 840, stock: 100 },
    { sku: "ST-002", name: "طقم أقلام حبر جاف أزرق (علبة 50 قلم)", category: "أدوات وقرطاسية مكتبية", cost: 110, price: 175, stock: 200 },
    { sku: "ST-003", name: "ملف حفظ وثائق بلاستيكي بحلقات A4", category: "أدوات وقرطاسية مكتبية", cost: 25, price: 45, stock: 400 },
    { sku: "ST-004", name: "دباسة مكتبية ثقيلة مع علبة دبابيس", category: "أدوات وقرطاسية مكتبية", cost: 85, price: 140, stock: 90 },
    { sku: "ST-005", name: "دفتر ملاحظات سلك مقاس A5 مسطر 100 ورقة", category: "أدوات وقرطاسية مكتبية", cost: 35, price: 65, stock: 250 },

    // Packaging
    { sku: "PK-001", name: "كرتون شحن مقوى مقاس 40x30x25 سم", category: "مستلزمات التعبئة والتغليف", cost: 18, price: 32, stock: 600 },
    { sku: "PK-002", name: "كرتون شحن صغير 25x20x15 سم", category: "مستلزمات التعبئة والتغليف", cost: 12, price: 22, stock: 800 },
    { sku: "PK-003", name: "شريط لاصق شفاف عريض 48 ملم x 100 ياردة", category: "مستلزمات التعبئة والتغليف", cost: 22, price: 40, stock: 500 },
    { sku: "PK-004", name: "لفة بلاستيك فقاعي لحماية الشحنات 50 سم x 50 م", category: "مستلزمات التعبئة والتغليف", cost: 160, price: 260, stock: 50 },
    { sku: "PK-005", name: "سترتش فيلم تغليف صناعي 50 سم 2.5 كجم", category: "مستلزمات التعبئة والتغليف", cost: 190, price: 290, stock: 75 },

    // Networking
    { sku: "NT-001", name: "كابل شبكة Cat6 نحاس خالص بطول 305 متر", category: "شبكات وكابلات", cost: 1400, price: 2100, stock: 30 },
    { sku: "NT-002", name: "باتش كورد شبكة Cat6 طول 3 أمتار رمادي", category: "شبكات وكابلات", cost: 28, price: 55, stock: 220 },
    { sku: "NT-003", name: "سويتش شبكة 8 منافذ Gigabit معدني", category: "شبكات وكابلات", cost: 380, price: 590, stock: 40 },
    { sku: "NT-004", name: "كونكتور شبكة RJ45 كيس 100 حبة", category: "شبكات وكابلات", cost: 65, price: 110, stock: 150 },
  ],

  customers: [
    { code: "CUST-001", name: "مؤسسة الأهرام للتوزيع والخدمات", phone: "+20 10 1111 2222", email: "orders@ahram-dist.com", address: "وسط البلد، القاهرة", creditLimit: 150000, balance: 12500 },
    { code: "CUST-002", name: "شركة النيل للتجارة العامة والتوريدات", phone: "+20 11 2222 3333", email: "nile.trade@gmail.com", address: "الدقي، الجيزة", creditLimit: 200000, balance: 45000 },
    { code: "CUST-003", name: "مكتبة الشرق الأوسط الحديثة", phone: "+20 12 3333 4444", email: "info@me-stationery.com", address: "مدينة نصر، القاهرة", creditLimit: 75000, balance: 8200 },
    { code: "CUST-004", name: "شركة سمارت هوم للحلول الرقمية", phone: "+20 10 4444 5555", email: "sales@smarthome-eg.com", address: "المعادي، القاهرة", creditLimit: 120000, balance: 0 },
    { code: "CUST-005", name: "مؤسسة الإسكندرية للتجارة والشحن", phone: "+20 12 5555 6666", email: "alex.trade@outlook.com", address: "سموحة، الإسكندرية", creditLimit: 180000, balance: 28400 },
    { code: "CUST-006", name: "مركز الأمل لخدمات الكمبيوتر والشبكات", phone: "+20 10 6666 7777", email: "alamal.comp@yahoo.com", address: "المنصورة، الدقهلية", creditLimit: 60000, balance: 5100 },
    { code: "CUST-007", name: "شركة الدلتا للتوزيع واللوجستيات", phone: "+20 11 7777 8888", email: "supply@delta-dist.com", address: "طنطا، الغربية", creditLimit: 250000, balance: 64000 },
    { code: "CUST-008", name: "متجر تكنو سيتي للإلكترونيات", phone: "+20 10 8888 9999", email: "techno.cairo@gmail.com", address: "شبرا، القاهرة", creditLimit: 90000, balance: 15300 },
    { code: "CUST-009", name: "مؤسسة الفرسان للمقاولات والتوريدات", phone: "+20 12 9999 0000", email: "alforsan.supply@gmail.com", address: "السادس من أكتوبر، الجيزة", creditLimit: 300000, balance: 0 },
    { code: "CUST-010", name: "شركة المستقبل للحلول المكتبية المتكاملة", phone: "+20 10 0000 1111", email: "info@future-offices.com", address: "مصر الجديدة، القاهرة", creditLimit: 100000, balance: 19800 },
  ],

  suppliers: [
    { code: "SUPP-001", name: "الشركة الدولية للاستيراد والتوزيع", phone: "+20 2 3344 5566", email: "import@global-trading.com", address: "المنطقة الحرة، الإسكندرية", balance: 54000 },
    { code: "SUPP-002", name: "مصنع الوفاق للصناعات الورقية والتعبئة", phone: "+20 15 1111 2222", email: "sales@wefaq-paper.com", address: "العاشر من رمضان، الشرقية", balance: 32000 },
    { code: "SUPP-003", name: "شركة ميجا تك للمعدات الإلكترونية", phone: "+20 2 2455 6677", email: "supply@megatech-dist.com", address: "العبور، القليوبية", balance: 88000 },
    { code: "SUPP-004", name: "مؤسسة كابلات الشرق للأدوات الكهربائية والشبكات", phone: "+20 2 2788 9900", email: "orders@orientcables.com", address: "حلوان، القاهرة", balance: 15000 },
    { code: "SUPP-005", name: "شركة النور للمستلزمات البلاستيكية والتغليف", phone: "+20 10 5544 3322", email: "info@alnoor-plastic.com", address: "السادات، المنوفية", balance: 0 },
  ],

  employees: [
    { code: "EMP-001", name: "محمود حسن الشريف", nationalId: "28501010101111", emailLocal: "m.hassan", phone: "+20 10 9876 5432", hireDate: "2021-01-15", department: "MGMT", position: "GM", salary: 35000 },
    { code: "EMP-002", name: "سارة فاروق العدلي", nationalId: "29002020202222", emailLocal: "s.adel", phone: "+20 11 8765 4321", hireDate: "2022-03-01", department: "FIN", position: "FM", salary: 26000 },
    { code: "EMP-003", name: "أحمد جمال الدين", nationalId: "29203030303333", emailLocal: "a.gamal", phone: "+20 12 7654 3210", hireDate: "2023-05-10", department: "FIN", position: "ACC", salary: 14000 },
    { code: "EMP-004", name: "كريم عبد الرحمن", nationalId: "28804040404444", emailLocal: "k.abdelrahman", phone: "+20 10 6543 2109", hireDate: "2021-08-20", department: "SALES", position: "SM", salary: 22000 },
    { code: "EMP-005", name: "طارق زياد منصور", nationalId: "29505050505555", emailLocal: "t.ziad", phone: "+20 11 5432 1098", hireDate: "2023-09-01", department: "SALES", position: "REP", salary: 11000 },
    { code: "EMP-006", name: "ياسر إبراهيم حجازي", nationalId: "28706060606666", emailLocal: "y.hegazi", phone: "+20 12 4321 0987", hireDate: "2022-01-10", department: "LOG", position: "WH_MGR", salary: 18000 },
    { code: "EMP-007", name: "مصطفى كمال النجار", nationalId: "29407070707777", emailLocal: "m.kamal", phone: "+20 10 3210 9876", hireDate: "2023-02-15", department: "LOG", position: "WH_KPR", salary: 9500 },
    { code: "EMP-008", name: "سامح ربيع الجندي", nationalId: "29108080808888", emailLocal: "s.elgendy", phone: "+20 11 2109 8765", hireDate: "2023-06-01", department: "LOG", position: "LOG_SUP", salary: 10500 },
  ],
};
