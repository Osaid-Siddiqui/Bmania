export type UserRole = 'admin' | 'manager' | 'cashier' | 'kitchen';

export interface UserAccount {
  id: string;
  username: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface Employee {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  jobTitle: string;
  department: 'Kitchen' | 'Front of House' | 'Management' | 'Delivery';
  joiningDate: string;
  salary: number;
  status: 'Active' | 'On Leave' | 'Inactive';
  assignedRole: UserRole;
  createdAt: string;
}

export type CustomerSegment = 'New' | 'Returning' | 'Regular' | 'Inactive' | 'VIP';

export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  cityArea: string;
  registrationDate: string;
  customerType: CustomerSegment;
  totalOrders: number;
  totalSpending: number;
  averageOrderValue: number;
  lastOrderDate: string | null;
  preferredProducts: string[];
  loyaltyPoints: number;
  notes: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface CustomerAddress {
  id: string;
  customerId: string;
  label: string;
  streetAddress: string;
  cityArea: string;
  instructions: string;
  isDefault: boolean;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  active: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  priceDelta: number;
}

export interface ProductAddon {
  id: string;
  name: string;
  price: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  imageUrl: string;
  visualTone?: string;
  description: string;
  sellingPrice: number;
  ingredientCost: number;
  prepTimeMinutes: number;
  available: boolean;
  isFeatured?: boolean;
  isCombo?: boolean;
  variants: ProductVariant[];
  addons: ProductAddon[];
  createdAt: string;
}

export interface RecipeIngredient {
  inventoryItemId: string;
  inventoryItemName: string;
  unit: string;
  quantity: number;
}

export interface Recipe {
  id: string;
  productId: string;
  ingredients: RecipeIngredient[];
  updatedAt: string;
}

export type OrderSource = 'Website' | 'POS' | 'Manual' | 'Phone';
export type OrderStatus =
  | 'New'
  | 'Confirmed'
  | 'Preparing'
  | 'Ready'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';
export type PaymentMethod = 'Cash' | 'Card' | 'Online (Simulated)' | 'Wallet';
export type PaymentStatus = 'Paid' | 'Pending' | 'Refunded';
export type OrderType = 'Dine-In' | 'Takeaway' | 'Delivery';

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  selectedVariant?: string;
  selectedAddons: string[];
  notes?: string;
  lineTotal: number;
}

export interface OrderTimelineEvent {
  status: string;
  timestamp: string;
  actor: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  cityArea?: string;
  orderDate: string;
  orderType: OrderType;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  deliveryFee: number;
  taxAmount: number;
  finalTotal: number;
  cogsTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  source: OrderSource;
  deliveryInstructions: string;
  assignedDriver?: string;
  internalNotes?: string;
  status: OrderStatus;
  inventoryDeducted: boolean;
  inventoryRestored: boolean;
  loyaltyAwarded: boolean;
  cashierId?: string;
  timeline: OrderTimelineEvent[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  amount: number;
  method: PaymentMethod;
  status: 'Completed' | 'Refunded' | 'Pending';
  recordedBy: string;
  createdAt: string;
}

export type InventoryCategory =
  | 'Chicken'
  | 'Beef'
  | 'Buns'
  | 'Cheese'
  | 'Fries'
  | 'Vegetables'
  | 'Sauces'
  | 'Drinks'
  | 'Packaging'
  | 'Cooking Oil'
  | 'Other Materials';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  currentStock: number;
  minStock: number;
  purchaseCost: number;
  supplierId: string;
  supplierName: string;
  expiryDate: string;
  lastPurchaseDate: string;
  updatedAt: string;
}

export type InventoryTxType =
  | 'stock_in'
  | 'stock_out'
  | 'order_deduction'
  | 'order_restore'
  | 'adjustment'
  | 'transfer'
  | 'wastage'
  | 'expired'
  | 'audit';

export interface InventoryTransaction {
  id: string;
  inventoryItemId: string;
  inventoryItemName: string;
  type: InventoryTxType;
  quantityDelta: number;
  unit: string;
  referenceId?: string;
  note: string;
  actor: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  suppliedItems: string[];
  outstandingBalance: number;
  paymentTerms: string;
  createdAt: string;
}

export interface PurchaseItem {
  inventoryItemId: string;
  inventoryItemName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
}

export interface Purchase {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  items: PurchaseItem[];
  totalAmount: number;
  paymentStatus: 'Paid' | 'Unpaid' | 'Partial';
  status: 'Pending' | 'Received';
  receivedProcessed: boolean;
  invoiceNumber: string;
  notes: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'Rent'
  | 'Salaries'
  | 'Electricity'
  | 'Gas'
  | 'Water'
  | 'Packaging'
  | 'Delivery'
  | 'Maintenance'
  | 'Marketing'
  | 'Miscellaneous';

export interface Expense {
  id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Card';
  receiptReference?: string;
  notes: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  clockIn: string;
  clockOut: string | null;
  status: 'Present' | 'Late' | 'Absent';
  notes: string;
}

export interface ShiftSchedule {
  id: string;
  employeeId: string;
  employeeName: string;
  dayOfWeek: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  shiftStart: string;
  shiftEnd: string;
  station: string;
}

export interface SalaryRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  month: string;
  baseSalary: number;
  bonuses: number;
  deductions: number;
  netPay: number;
  status: 'Paid' | 'Pending';
  paymentDate: string | null;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'Fixed' | 'Percentage';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount: number;
  usageLimit: number;
  usageCount: number;
  expiryDate: string;
  active: boolean;
  createdAt: string;
}

export interface LoyaltyTransaction {
  id: string;
  customerId: string;
  customerName: string;
  orderId?: string;
  type: 'Earn' | 'Redeem' | 'Bonus' | 'Reversal';
  points: number;
  description: string;
  createdAt: string;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  segment: CustomerSegment | 'All';
  channel: 'WhatsApp Simulation' | 'Email Draft' | 'In-Store Promo';
  messagePreview: string;
  targetCount: number;
  status: 'Draft' | 'Simulated Send';
  createdAt: string;
}

export interface CustomerFeedback {
  id: string;
  customerId: string;
  customerName: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  message: string;
  submissionDate: string;
  status: 'Open' | 'Resolved';
  internalNotes: string;
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  type: 'order' | 'inventory' | 'purchase' | 'customer' | 'system';
  read: boolean;
  link: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorName: string;
  actorRole: UserRole | 'Customer';
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface CashRegisterSession {
  id: string;
  openedBy: string;
  openedAt: string;
  closedBy?: string;
  closedAt?: string;
  openingCash: number;
  cashSales: number;
  cashExpenses: number;
  cashRefunds: number;
  expectedCash: number;
  actualCash?: number;
  difference?: number;
  status: 'Open' | 'Closed';
}

export interface DeliveryZone {
  id: string;
  areaName: string;
  fee: number;
  minOrderValue: number;
  estimatedMinutes: number;
  enabled: boolean;
}

export interface SystemSettings {
  id: 'singleton';
  restaurantName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  openingHours: string;
  currencySymbol: string;
  taxRatePercent: number;
  publicWebsiteEnabled: boolean;
  inventoryDeductionStage: 'Confirmed' | 'Preparing' | 'Delivered';
  autoRestoreOnCancel: boolean;
  loyaltyPointsPerDollar: number;
  loyaltyDollarPerPoint: number;
  segmentationRules: {
    vipMinSpend: number;
    regularMinOrders: number;
    inactiveDays: number;
  };
  paymentMethodsEnabled: PaymentMethod[];
  deliveryZones: DeliveryZone[];
  rolePermissions: Record<UserRole, string[]>;
}
