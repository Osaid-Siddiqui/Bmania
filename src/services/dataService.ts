import { db } from '../db/dexieDb';
import { ensureSeededDatabase, hashPassword } from '../db/seedData';
import { formatMoney } from '../utils/formatCurrency';
import type {
  ActivityLog,
  AppNotification,
  AttendanceRecord,
  CashRegisterSession,
  Category,
  Coupon,
  Customer,
  CustomerFeedback,
  CustomerSegment,
  Employee,
  Expense,
  InventoryItem,
  InventoryTransaction,
  InventoryTxType,
  LoyaltyTransaction,
  MarketingCampaign,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  Product,
  Purchase,
  Recipe,
  SalaryRecord,
  ShiftSchedule,
  Supplier,
  SystemSettings,
  UserAccount,
  UserRole,
} from '../types/domain';

const DB_EVENT = 'bmania:db-changed';
let channel: BroadcastChannel | null = null;
try {
  channel = new BroadcastChannel('bmania_sync');
} catch {
  channel = null;
}

export function emitDbChange(scope = 'all'): void {
  window.dispatchEvent(new CustomEvent(DB_EVENT, { detail: scope }));
  channel?.postMessage(scope);
}

export function subscribeDbChange(cb: () => void): () => void {
  const onEvent = () => cb();
  window.addEventListener(DB_EVENT, onEvent);
  const onMsg = () => cb();
  channel?.addEventListener('message', onMsg);
  return () => {
    window.removeEventListener(DB_EVENT, onEvent);
    channel?.removeEventListener('message', onMsg);
  };
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^0-9+]/g, '');
}

export function computeCustomerSegment(
  totalOrders: number,
  totalSpending: number,
  lastOrderDate: string | null,
  rules: SystemSettings['segmentationRules']
): CustomerSegment {
  if (lastOrderDate) {
    const daysSince = (Date.now() - new Date(lastOrderDate).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSince >= rules.inactiveDays) return 'Inactive';
  }
  if (totalSpending >= rules.vipMinSpend) return 'VIP';
  if (totalOrders >= rules.regularMinOrders) return 'Regular';
  if (totalOrders >= 2) return 'Returning';
  return 'New';
}

export const dataService = {
  async init(): Promise<void> {
    await ensureSeededDatabase();
  },

  async authenticate(username: string, password: string): Promise<UserAccount | null> {
    await ensureSeededDatabase();
    const cleanUser = username.trim().toLowerCase();
    const user = await db.users.where('username').equals(cleanUser).first();
    if (!user || !user.active) return null;
    const hash = await hashPassword(password);
    if (hash !== user.passwordHash) return null;
    await this.logActivity(user.fullName, user.role, 'User Login', 'User', user.id, `Signed in to ${user.role.toUpperCase()} panel`);
    return user;
  },

  async getSettings(): Promise<SystemSettings> {
    await ensureSeededDatabase();
    const s = await db.settings.get('singleton');
    if (!s) throw new Error('System settings missing');
    return s;
  },

  async updateSettings(patch: Partial<SystemSettings>, actorName: string, actorRole: UserRole): Promise<SystemSettings> {
    const current = await this.getSettings();
    const next: SystemSettings = { ...current, ...patch, id: 'singleton' };
    await db.settings.put(next);
    await this.logActivity(actorName, actorRole, 'Updated System Settings', 'Settings', 'singleton', 'Modified system configuration');
    emitDbChange('settings');
    return next;
  },

  async logActivity(
    actorName: string,
    actorRole: UserRole | 'Customer',
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ): Promise<void> {
    const entry: ActivityLog = {
      id: uid('act'),
      actorName,
      actorRole,
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    };
    await db.activityLogs.put(entry);
  },

  async addNotification(
    title: string,
    description: string,
    type: AppNotification['type'],
    link: string
  ): Promise<void> {
    await db.notifications.put({
      id: uid('not'),
      title,
      description,
      type,
      read: false,
      link,
      createdAt: new Date().toISOString(),
    });
  },

  async deductOrderInventory(order: Order, actorName: string): Promise<void> {
    if (order.inventoryDeducted) return;
    const recipes = await db.recipes.toArray();
    const recipeMap = new Map(recipes.map((r) => [r.productId, r]));
    const now = new Date().toISOString();

    for (const item of order.items) {
      const recipe = recipeMap.get(item.productId);
      if (!recipe) continue;
      for (const ing of recipe.ingredients) {
        const inv = await db.inventoryItems.get(ing.inventoryItemId);
        if (!inv) continue;
        const delta = Number((ing.quantity * item.quantity).toFixed(3));
        const nextStock = Math.max(0, Number((inv.currentStock - delta).toFixed(3)));
        await db.inventoryItems.update(inv.id, { currentStock: nextStock, updatedAt: now });
        await db.inventoryTransactions.put({
          id: uid('itx'),
          inventoryItemId: inv.id,
          inventoryItemName: inv.name,
          type: 'order_deduction',
          quantityDelta: -delta,
          unit: inv.unit,
          referenceId: order.orderNumber,
          note: `Recipe deduction for ${order.orderNumber} (${item.quantity}x ${item.productName})`,
          actor: actorName,
          createdAt: now,
        });

        if (nextStock <= inv.minStock) {
          await this.addNotification(
            nextStock === 0 ? `Out of Stock: ${inv.name}` : `Low Stock: ${inv.name}`,
            `Remaining stock is ${nextStock} ${inv.unit} (minimum ${inv.minStock} ${inv.unit}).`,
            'inventory',
            '/crm/inventory'
          );
        }
      }
    }

    await db.orders.update(order.id, { inventoryDeducted: true, updatedAt: now });
  },

  async restoreOrderInventory(order: Order, actorName: string): Promise<void> {
    if (!order.inventoryDeducted || order.inventoryRestored) return;
    const recipes = await db.recipes.toArray();
    const recipeMap = new Map(recipes.map((r) => [r.productId, r]));
    const now = new Date().toISOString();

    for (const item of order.items) {
      const recipe = recipeMap.get(item.productId);
      if (!recipe) continue;
      for (const ing of recipe.ingredients) {
        const inv = await db.inventoryItems.get(ing.inventoryItemId);
        if (!inv) continue;
        const delta = Number((ing.quantity * item.quantity).toFixed(3));
        const nextStock = Number((inv.currentStock + delta).toFixed(3));
        await db.inventoryItems.update(inv.id, { currentStock: nextStock, updatedAt: now });
        await db.inventoryTransactions.put({
          id: uid('itx'),
          inventoryItemId: inv.id,
          inventoryItemName: inv.name,
          type: 'order_restore',
          quantityDelta: delta,
          unit: inv.unit,
          referenceId: order.orderNumber,
          note: `Inventory restored after cancellation of ${order.orderNumber}`,
          actor: actorName,
          createdAt: now,
        });
      }
    }

    await db.orders.update(order.id, { inventoryRestored: true, updatedAt: now });
  },

  async refreshCustomerStats(customerId: string): Promise<void> {
    const customer = await db.customers.get(customerId);
    if (!customer) return;
    const settings = await this.getSettings();
    const orders = await db.orders.where('customerId').equals(customerId).toArray();
    const validOrders = orders.filter((o) => o.status !== 'Cancelled');
    const totalOrders = validOrders.length;
    const totalSpending = Number(validOrders.reduce((s, o) => s + o.finalTotal, 0).toFixed(2));
    const averageOrderValue = totalOrders > 0 ? Number((totalSpending / totalOrders).toFixed(2)) : 0;
    const sorted = [...validOrders].sort((a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime());
    const lastOrderDate = sorted[0]?.orderDate ?? customer.lastOrderDate;

    const productFreq = new Map<string, number>();
    for (const o of validOrders) {
      for (const it of o.items) {
        productFreq.set(it.productName, (productFreq.get(it.productName) ?? 0) + it.quantity);
      }
    }
    const preferredProducts = [...productFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);

    const customerType = computeCustomerSegment(totalOrders, totalSpending, lastOrderDate, settings.segmentationRules);

    await db.customers.update(customerId, {
      totalOrders,
      totalSpending,
      averageOrderValue,
      lastOrderDate,
      preferredProducts,
      customerType,
    });
  },

  async awardOrderLoyalty(order: Order): Promise<void> {
    if (order.loyaltyAwarded || order.status === 'Cancelled' || order.paymentStatus !== 'Paid') return;
    const settings = await this.getSettings();
    const points = Math.floor(order.finalTotal * settings.loyaltyPointsPerDollar);
    if (points <= 0) return;

    const customer = await db.customers.get(order.customerId);
    if (!customer) return;
    await db.customers.update(customer.id, { loyaltyPoints: customer.loyaltyPoints + points });
    await db.loyaltyTransactions.put({
      id: uid('loy'),
      customerId: customer.id,
      customerName: customer.fullName,
      orderId: order.id,
      type: 'Earn',
      points,
      description: `Points earned on order ${order.orderNumber}`,
      createdAt: new Date().toISOString(),
    });
    await db.orders.update(order.id, { loyaltyAwarded: true });
  },

  async createOrder(input: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    deliveryAddress: string;
    cityArea?: string;
    orderType: OrderType;
    items: OrderItem[];
    discount?: number;
    couponCode?: string;
    redeemPoints?: number;
    deliveryFee: number;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    source: OrderSource;
    deliveryInstructions?: string;
    initialStatus?: OrderStatus;
    cashierId?: string;
    actorName: string;
    actorRole: UserRole | 'Customer';
  }): Promise<Order> {
    const settings = await this.getSettings();
    const now = new Date().toISOString();

    return db.transaction(
      'rw',
      [
        db.customers,
        db.customerAddresses,
        db.orders,
        db.payments,
        db.inventoryItems,
        db.inventoryTransactions,
        db.recipes,
        db.coupons,
        db.loyaltyTransactions,
        db.notifications,
        db.activityLogs,
        db.cashRegisterSessions,
        db.settings,
      ],
      async () => {
        // 1. Match or create customer by phone number (no duplicates)
        const targetPhone = normalizePhone(input.customerPhone);
        const allCustomers = await db.customers.toArray();
        let customer = allCustomers.find((c) => normalizePhone(c.phone) === targetPhone);

        if (!customer) {
          customer = {
            id: uid('cus'),
            fullName: input.customerName.trim(),
            phone: input.customerPhone.trim(),
            email: input.customerEmail?.trim() || '',
            address: input.deliveryAddress.trim(),
            cityArea: input.cityArea || 'Downtown Core',
            registrationDate: now.split('T')[0],
            customerType: 'New',
            totalOrders: 0,
            totalSpending: 0,
            averageOrderValue: 0,
            lastOrderDate: now,
            preferredProducts: [],
            loyaltyPoints: 0,
            notes: '',
            createdAt: now,
          };
          await db.customers.put(customer);
          await this.addNotification(
            `New Customer Registered: ${customer.fullName}`,
            `Phone ${customer.phone} · ${customer.cityArea}`,
            'customer',
            '/crm/customers'
          );
        } else if (input.deliveryAddress && input.orderType === 'Delivery') {
          await db.customers.update(customer.id, {
            address: input.deliveryAddress.trim(),
            cityArea: input.cityArea || customer.cityArea,
            email: input.customerEmail?.trim() || customer.email,
          });
        }

        // 2. Totals & Coupon
        const subtotal = Number(input.items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
        let discount = Number((input.discount ?? 0).toFixed(2));

        if (input.couponCode) {
          const codeUpper = input.couponCode.trim().toUpperCase();
          const coupon = await db.coupons.where('code').equals(codeUpper).first();
          if (coupon && coupon.active && coupon.usageCount < coupon.usageLimit && subtotal >= coupon.minOrderAmount) {
            const cpnDiscount =
              coupon.discountType === 'Fixed'
                ? coupon.discountValue
                : Math.min((subtotal * coupon.discountValue) / 100, coupon.maxDiscount);
            discount = Number(Math.max(discount, cpnDiscount).toFixed(2));
            await db.coupons.update(coupon.id, { usageCount: coupon.usageCount + 1 });
          }
        }

        if (input.redeemPoints && input.redeemPoints > 0 && customer.loyaltyPoints >= input.redeemPoints) {
          const ptsValue = Number((input.redeemPoints * settings.loyaltyDollarPerPoint).toFixed(2));
          discount = Number((discount + ptsValue).toFixed(2));
          await db.customers.update(customer.id, { loyaltyPoints: customer.loyaltyPoints - input.redeemPoints });
          await db.loyaltyTransactions.put({
            id: uid('loy'),
            customerId: customer.id,
            customerName: customer.fullName,
            type: 'Redeem',
            points: -input.redeemPoints,
            description: `Redeemed ${input.redeemPoints} points (${formatMoney(ptsValue, settings.currencySymbol)})`,
            createdAt: now,
          });
        }

        const taxable = Math.max(0, subtotal - discount);
        const taxAmount = Number(((taxable * settings.taxRatePercent) / 100).toFixed(2));
        const finalTotal = Number((taxable + taxAmount + input.deliveryFee).toFixed(2));
        const cogsTotal = Number(input.items.reduce((s, i) => s + i.unitCost * i.quantity, 0).toFixed(2));

        const allOrders = await db.orders.toArray();
        const nextNum = 1001 + allOrders.length;
        const orderNumber = `BM-${nextNum}`;
        const status: OrderStatus = input.initialStatus ?? (input.source === 'POS' ? 'Confirmed' : 'New');

        const order: Order = {
          id: uid('ord'),
          orderNumber,
          customerId: customer.id,
          customerName: customer.fullName,
          customerPhone: customer.phone,
          deliveryAddress: input.deliveryAddress,
          cityArea: input.cityArea,
          orderDate: now,
          orderType: input.orderType,
          items: input.items,
          subtotal,
          discount,
          couponCode: input.couponCode?.toUpperCase(),
          deliveryFee: input.deliveryFee,
          taxAmount,
          finalTotal,
          cogsTotal,
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paymentStatus,
          source: input.source,
          deliveryInstructions: input.deliveryInstructions || '',
          status,
          inventoryDeducted: false,
          inventoryRestored: false,
          loyaltyAwarded: false,
          cashierId: input.cashierId,
          timeline: [
            {
              status,
              timestamp: now,
              actor: input.actorName,
              note: `Created via ${input.source}`,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };

        await db.orders.put(order);

        // 3. Payment record & Cash Register update
        if (input.paymentStatus === 'Paid') {
          await db.payments.put({
            id: uid('pay'),
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount: finalTotal,
            method: input.paymentMethod,
            status: 'Completed',
            recordedBy: input.actorName,
            createdAt: now,
          });

          if (input.paymentMethod === 'Cash') {
            const openSession = await db.cashRegisterSessions.where('status').equals('Open').first();
            if (openSession) {
              const cashSales = Number((openSession.cashSales + finalTotal).toFixed(2));
              const expectedCash = Number(
                (openSession.openingCash + cashSales - openSession.cashExpenses - openSession.cashRefunds).toFixed(2)
              );
              await db.cashRegisterSessions.update(openSession.id, { cashSales, expectedCash });
            }
          }
        }

        // 4. Inventory deduction if configured stage is met
        const stageOrder: OrderStatus[] = ['New', 'Confirmed', 'Preparing', 'Ready', 'Dispatched', 'Delivered'];
        if (stageOrder.indexOf(status) >= stageOrder.indexOf(settings.inventoryDeductionStage)) {
          await this.deductOrderInventory(order, input.actorName);
          order.inventoryDeducted = true;
        }

        // 5. Loyalty points if paid
        if (input.paymentStatus === 'Paid') {
          await this.awardOrderLoyalty(order);
        }

        // 6. Customer stats & segmentation
        await this.refreshCustomerStats(customer.id);

        // 7. Notifications & activity logs
        await this.addNotification(
          input.source === 'Website' ? `New Website Order ${orderNumber}` : `New ${input.source} Order ${orderNumber}`,
          `${customer.fullName} · ${formatMoney(finalTotal, settings.currencySymbol)} (${input.orderType})`,
          'order',
          '/crm/orders'
        );
        await this.logActivity(
          input.actorName,
          input.actorRole,
          'Created Order',
          'Order',
          orderNumber,
          `${input.source} order for ${customer.fullName} (${formatMoney(finalTotal, settings.currencySymbol)})`
        );

        emitDbChange('orders');
        return order;
      }
    );
  },

  async updateOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    actorName: string,
    actorRole: UserRole,
    note?: string
  ): Promise<void> {
    const order = await db.orders.get(orderId);
    if (!order || order.status === nextStatus) return;
    const settings = await this.getSettings();
    const now = new Date().toISOString();

    await db.transaction(
      'rw',
      [
        db.orders,
        db.inventoryItems,
        db.inventoryTransactions,
        db.recipes,
        db.customers,
        db.loyaltyTransactions,
        db.notifications,
        db.activityLogs,
        db.settings,
      ],
      async () => {
        const timeline = [
          ...order.timeline,
          { status: nextStatus, timestamp: now, actor: actorName, note },
        ];
        await db.orders.update(orderId, { status: nextStatus, timeline, updatedAt: now });

        const stageOrder: OrderStatus[] = ['New', 'Confirmed', 'Preparing', 'Ready', 'Dispatched', 'Delivered'];
        if (
          nextStatus !== 'Cancelled' &&
          !order.inventoryDeducted &&
          stageOrder.indexOf(nextStatus) >= stageOrder.indexOf(settings.inventoryDeductionStage)
        ) {
          await this.deductOrderInventory(order, actorName);
        }

        if (nextStatus === 'Cancelled') {
          if (settings.autoRestoreOnCancel && order.inventoryDeducted && !order.inventoryRestored) {
            await this.restoreOrderInventory(order, actorName);
          }
          await this.addNotification(
            `Order Cancelled: ${order.orderNumber}`,
            `${order.customerName} · Cancelled by ${actorName}`,
            'order',
            '/crm/orders'
          );
          await this.refreshCustomerStats(order.customerId);
        }

        if (nextStatus === 'Ready') {
          await this.addNotification(
            `Order Ready: ${order.orderNumber}`,
            `${order.customerName} (${order.orderType}) is ready for pickup/dispatch.`,
            'order',
            '/crm/orders'
          );
        }

        if (nextStatus === 'Delivered' && order.paymentStatus === 'Paid' && !order.loyaltyAwarded) {
          await this.awardOrderLoyalty(order);
        }

        await this.logActivity(
          actorName,
          actorRole,
          'Updated Order Status',
          'Order',
          order.orderNumber,
          `${order.status} -> ${nextStatus}${note ? ` (${note})` : ''}`
        );
      }
    );

    emitDbChange('orders');
  },

  async updateOrderPayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    paymentMethod: PaymentMethod,
    actorName: string,
    actorRole: UserRole
  ): Promise<void> {
    const order = await db.orders.get(orderId);
    if (!order) return;
    const now = new Date().toISOString();

    await db.transaction(
      'rw',
      [db.orders, db.payments, db.customers, db.loyaltyTransactions, db.cashRegisterSessions, db.activityLogs, db.settings],
      async () => {
        await db.orders.update(orderId, { paymentStatus, paymentMethod, updatedAt: now });

        if (paymentStatus === 'Paid' && order.paymentStatus !== 'Paid') {
          await db.payments.put({
            id: uid('pay'),
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount: order.finalTotal,
            method: paymentMethod,
            status: 'Completed',
            recordedBy: actorName,
            createdAt: now,
          });
          if (paymentMethod === 'Cash') {
            const openSession = await db.cashRegisterSessions.where('status').equals('Open').first();
            if (openSession) {
              const cashSales = Number((openSession.cashSales + order.finalTotal).toFixed(2));
              const expectedCash = Number(
                (openSession.openingCash + cashSales - openSession.cashExpenses - openSession.cashRefunds).toFixed(2)
              );
              await db.cashRegisterSessions.update(openSession.id, { cashSales, expectedCash });
            }
          }
          await this.awardOrderLoyalty({ ...order, paymentStatus: 'Paid' });
        }

        if (paymentStatus === 'Refunded' && order.paymentStatus !== 'Refunded') {
          await db.payments.put({
            id: uid('pay'),
            orderId: order.id,
            orderNumber: order.orderNumber,
            amount: order.finalTotal,
            method: paymentMethod,
            status: 'Refunded',
            recordedBy: actorName,
            createdAt: now,
          });
          if (paymentMethod === 'Cash') {
            const openSession = await db.cashRegisterSessions.where('status').equals('Open').first();
            if (openSession) {
              const cashRefunds = Number((openSession.cashRefunds + order.finalTotal).toFixed(2));
              const expectedCash = Number(
                (openSession.openingCash + openSession.cashSales - openSession.cashExpenses - cashRefunds).toFixed(2)
              );
              await db.cashRegisterSessions.update(openSession.id, { cashRefunds, expectedCash });
            }
          }
        }

        await this.logActivity(
          actorName,
          actorRole,
          'Updated Payment',
          'Order',
          order.orderNumber,
          `Payment marked ${paymentStatus} (${paymentMethod})`
        );
      }
    );

    emitDbChange('orders');
  },

  async adjustInventory(
    inventoryItemId: string,
    type: InventoryTxType,
    quantityAmount: number,
    note: string,
    actorName: string,
    actorRole: UserRole
  ): Promise<void> {
    const item = await db.inventoryItems.get(inventoryItemId);
    if (!item) return;
    const now = new Date().toISOString();
    const isAdd = type === 'stock_in' || type === 'order_restore';
    const delta = isAdd ? Math.abs(quantityAmount) : -Math.abs(quantityAmount);
    const nextStock = Math.max(0, Number((item.currentStock + delta).toFixed(3)));

    await db.transaction('rw', [db.inventoryItems, db.inventoryTransactions, db.notifications, db.activityLogs], async () => {
      await db.inventoryItems.update(inventoryItemId, {
        currentStock: nextStock,
        lastPurchaseDate: type === 'stock_in' ? now.split('T')[0] : item.lastPurchaseDate,
        updatedAt: now,
      });
      await db.inventoryTransactions.put({
        id: uid('itx'),
        inventoryItemId: item.id,
        inventoryItemName: item.name,
        type,
        quantityDelta: delta,
        unit: item.unit,
        note,
        actor: actorName,
        createdAt: now,
      });
      if (nextStock <= item.minStock) {
        await this.addNotification(
          `Low Stock: ${item.name}`,
          `Stock level is now ${nextStock} ${item.unit}.`,
          'inventory',
          '/crm/inventory'
        );
      }
      await this.logActivity(
        actorName,
        actorRole,
        `Inventory ${type}`,
        'Inventory',
        item.name,
        `${delta >= 0 ? '+' : ''}${delta} ${item.unit} (${note})`
      );
    });
    emitDbChange('inventory');
  },

  async receivePurchase(purchaseId: string, actorName: string, actorRole: UserRole): Promise<void> {
    const purchase = await db.purchases.get(purchaseId);
    if (!purchase || purchase.receivedProcessed) return;
    const settings = await this.getSettings();
    const now = new Date().toISOString();

    await db.transaction(
      'rw',
      [db.purchases, db.inventoryItems, db.inventoryTransactions, db.suppliers, db.notifications, db.activityLogs],
      async () => {
        for (const item of purchase.items) {
          const inv = await db.inventoryItems.get(item.inventoryItemId);
          if (!inv) continue;
          const nextStock = Number((inv.currentStock + item.quantity).toFixed(3));
          await db.inventoryItems.update(inv.id, {
            currentStock: nextStock,
            purchaseCost: item.unitCost,
            lastPurchaseDate: now.split('T')[0],
            updatedAt: now,
          });
          await db.inventoryTransactions.put({
            id: uid('itx'),
            inventoryItemId: inv.id,
            inventoryItemName: inv.name,
            type: 'stock_in',
            quantityDelta: item.quantity,
            unit: inv.unit,
            referenceId: purchase.purchaseNumber,
            note: `Received ${purchase.purchaseNumber} from ${purchase.supplierName}`,
            actor: actorName,
            createdAt: now,
          });
        }

        if (purchase.paymentStatus !== 'Paid') {
          const sup = await db.suppliers.get(purchase.supplierId);
          if (sup) {
            await db.suppliers.update(sup.id, {
              outstandingBalance: Number((sup.outstandingBalance + purchase.totalAmount).toFixed(2)),
            });
          }
        }

        await db.purchases.update(purchaseId, { status: 'Received', receivedProcessed: true });
        await this.addNotification(
          `Purchase Received: ${purchase.purchaseNumber}`,
          `Stock updated from ${purchase.supplierName} (${formatMoney(purchase.totalAmount, settings.currencySymbol)}).`,
          'purchase',
          '/crm/suppliers'
        );
        await this.logActivity(
          actorName,
          actorRole,
          'Received Purchase',
          'Purchase',
          purchase.purchaseNumber,
          `Added ${purchase.items.length} line items to inventory`
        );
      }
    );
    emitDbChange('purchases');
  },

  async createExpense(expense: Omit<Expense, 'id' | 'createdAt'>, actorName: string, actorRole: UserRole): Promise<void> {
    const settings = await this.getSettings();
    const now = new Date().toISOString();
    const record: Expense = { ...expense, id: uid('exp'), createdAt: now };

    await db.transaction('rw', [db.expenses, db.cashRegisterSessions, db.activityLogs], async () => {
      await db.expenses.put(record);
      if (expense.paymentMethod === 'Cash') {
        const openSession = await db.cashRegisterSessions.where('status').equals('Open').first();
        if (openSession) {
          const cashExpenses = Number((openSession.cashExpenses + expense.amount).toFixed(2));
          const expectedCash = Number(
            (openSession.openingCash + openSession.cashSales - cashExpenses - openSession.cashRefunds).toFixed(2)
          );
          await db.cashRegisterSessions.update(openSession.id, { cashExpenses, expectedCash });
        }
      }
      await this.logActivity(
        actorName,
        actorRole,
        'Recorded Expense',
        'Expense',
        record.id,
        `${expense.category}: ${expense.description} (${formatMoney(expense.amount, settings.currencySymbol)})`
      );
    });
    emitDbChange('expenses');
  },

  async exportDatabaseBackup(): Promise<string> {
    const [
      settings,
      categories,
      products,
      recipes,
      inventoryItems,
      suppliers,
      purchases,
      customers,
      orders,
      expenses,
      employees,
      coupons,
    ] = await Promise.all([
      db.settings.get('singleton'),
      db.categories.toArray(),
      db.products.toArray(),
      db.recipes.toArray(),
      db.inventoryItems.toArray(),
      db.suppliers.toArray(),
      db.purchases.toArray(),
      db.customers.toArray(),
      db.orders.toArray(),
      db.expenses.toArray(),
      db.employees.toArray(),
      db.coupons.toArray(),
    ]);
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        settings,
        categories,
        products,
        recipes,
        inventoryItems,
        suppliers,
        purchases,
        customers,
        orders,
        expenses,
        employees,
        coupons,
      },
      null,
      2
    );
  },
};
