import Dexie, { type Table } from 'dexie';
import type {
  ActivityLog,
  AppNotification,
  AttendanceRecord,
  CashRegisterSession,
  Category,
  Coupon,
  Customer,
  CustomerAddress,
  CustomerFeedback,
  Employee,
  Expense,
  InventoryItem,
  InventoryTransaction,
  LoyaltyTransaction,
  MarketingCampaign,
  Order,
  PaymentRecord,
  Product,
  Purchase,
  Recipe,
  SalaryRecord,
  ShiftSchedule,
  Supplier,
  SystemSettings,
  UserAccount,
} from '../types/domain';

export class BManiaDatabase extends Dexie {
  users!: Table<UserAccount, string>;
  employees!: Table<Employee, string>;
  customers!: Table<Customer, string>;
  customerAddresses!: Table<CustomerAddress, string>;
  categories!: Table<Category, string>;
  products!: Table<Product, string>;
  recipes!: Table<Recipe, string>;
  orders!: Table<Order, string>;
  payments!: Table<PaymentRecord, string>;
  inventoryItems!: Table<InventoryItem, string>;
  inventoryTransactions!: Table<InventoryTransaction, string>;
  suppliers!: Table<Supplier, string>;
  purchases!: Table<Purchase, string>;
  expenses!: Table<Expense, string>;
  attendance!: Table<AttendanceRecord, string>;
  shifts!: Table<ShiftSchedule, string>;
  salaries!: Table<SalaryRecord, string>;
  coupons!: Table<Coupon, string>;
  loyaltyTransactions!: Table<LoyaltyTransaction, string>;
  campaigns!: Table<MarketingCampaign, string>;
  customerFeedback!: Table<CustomerFeedback, string>;
  notifications!: Table<AppNotification, string>;
  activityLogs!: Table<ActivityLog, string>;
  cashRegisterSessions!: Table<CashRegisterSession, string>;
  settings!: Table<SystemSettings, string>;

  constructor() {
    super('BManiaRestaurantDB');
    this.version(1).stores({
      users: 'id, username, role',
      employees: 'id, fullName, department, status, assignedRole',
      customers: 'id, phone, customerType, lastOrderDate',
      customerAddresses: 'id, customerId',
      categories: 'id, name, sortOrder',
      products: 'id, sku, categoryId, available',
      recipes: 'id, productId',
      orders: 'id, orderNumber, customerId, status, source, orderDate, paymentStatus',
      payments: 'id, orderId, method, status, createdAt',
      inventoryItems: 'id, name, category, supplierId, expiryDate',
      inventoryTransactions: 'id, inventoryItemId, type, referenceId, createdAt',
      suppliers: 'id, companyName',
      purchases: 'id, purchaseNumber, supplierId, status, purchaseDate',
      expenses: 'id, category, date',
      attendance: 'id, employeeId, date, status',
      shifts: 'id, employeeId, dayOfWeek',
      salaries: 'id, employeeId, month, status',
      coupons: 'id, code, active',
      loyaltyTransactions: 'id, customerId, orderId, createdAt',
      campaigns: 'id, segment, createdAt',
      customerFeedback: 'id, customerId, orderId, status, rating',
      notifications: 'id, type, read, createdAt',
      activityLogs: 'id, actorRole, entityType, createdAt',
      cashRegisterSessions: 'id, status, openedAt',
      settings: 'id',
    });
  }
}

export const db = new BManiaDatabase();
