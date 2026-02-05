import { Product, Order, InventoryMovement, User } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Products
  getProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product | undefined>;
  createProduct(product: Omit<Product, "id">): Promise<Product>;
  updateProduct(id: string, product: Partial<Product>): Promise<Product | undefined>;
  deleteProduct(id: string): Promise<boolean>;

  // Inventory
  getInventoryMovements(): Promise<InventoryMovement[]>;
  createInventoryMovement(movement: Omit<InventoryMovement, "id" | "timestamp">): Promise<InventoryMovement>;

  // Orders
  getOrders(): Promise<Order[]>;
  getOrder(id: string): Promise<Order | undefined>;
  createOrder(order: Omit<Order, "id" | "createdAt">): Promise<Order>;

  // Users (mock)
  getUser(id: string): Promise<User | undefined>;
}

export class MemStorage implements IStorage {
  private products: Map<string, Product>;
  private inventoryMovements: Map<string, InventoryMovement>;
  private orders: Map<string, Order>;
  private users: Map<string, User>;

  constructor() {
    this.products = new Map();
    this.inventoryMovements = new Map();
    this.orders = new Map();
    this.users = new Map();

    // Mock data
    this.initMockData();
  }

  private initMockData() {
    // Mock Products
    const mockProducts: Product[] = [
      {
        id: randomUUID(),
        sku: "SKU001",
        name: "Nước Cola 350ml",
        category: "Nước uống",
        unit: "Chai",
        costPrice: 5000,
        sellPrice: 10000,
        barcode: "123456789",
        stockWarning: 10,
        currentStock: 45,
        status: "active",
        createdAt: new Date("2024-01-15"),
      },
      {
        id: randomUUID(),
        sku: "SKU002",
        name: "Bánh Oreo",
        category: "Bánh snack",
        unit: "Hộp",
        costPrice: 8000,
        sellPrice: 15000,
        barcode: "123456790",
        stockWarning: 5,
        currentStock: 12,
        status: "active",
        createdAt: new Date("2024-01-10"),
      },
      {
        id: randomUUID(),
        sku: "SKU003",
        name: "Mì tôm Maruchan",
        category: "Thực phẩm",
        unit: "Gói",
        costPrice: 2000,
        sellPrice: 4500,
        barcode: "123456791",
        stockWarning: 20,
        currentStock: 3,
        status: "active",
        createdAt: new Date("2024-01-20"),
      },
      {
        id: randomUUID(),
        sku: "SKU004",
        name: "Sữa chua Vinamilk",
        category: "Sữa",
        unit: "Hộp",
        costPrice: 6000,
        sellPrice: 12000,
        barcode: "123456792",
        stockWarning: 15,
        currentStock: 8,
        status: "active",
        createdAt: new Date("2024-01-05"),
      },
      {
        id: randomUUID(),
        sku: "SKU005",
        name: "Kem Ốc Quế",
        category: "Đông lạnh",
        unit: "Cái",
        costPrice: 10000,
        sellPrice: 25000,
        barcode: "123456793",
        stockWarning: 5,
        currentStock: 62,
        status: "active",
        createdAt: new Date("2024-01-12"),
      },
    ];

    mockProducts.forEach((p) => this.products.set(p.id, p));

    // Mock Users
    const mockUser: User = {
      id: "user1",
      username: "admin",
      email: "admin@pos.com",
      name: "Quản trị viên",
      passwordHash: null,
    };
    this.users.set(mockUser.id, mockUser);

    // Mock Inventory Movements
    const movementIds = Array.from(this.products.values()).slice(0, 3);
    movementIds.forEach((p, idx) => {
      const movement: InventoryMovement = {
        id: randomUUID(),
        productId: p.id,
        type: idx % 2 === 0 ? "IN" : "OUT",
        quantity: idx % 2 === 0 ? 20 : 5,
        notes: idx % 2 === 0 ? "Nhập hàng từ NCC A" : "Bán hàng",
        timestamp: new Date(Date.now() - idx * 86400000),
      };
      this.inventoryMovements.set(movement.id, movement);
    });

    // Mock Orders
    const order1: Order = {
      id: "ORD001",
      customerName: "Nguyễn Văn A",
      items: [
        {
          productId: Array.from(this.products.values())[0].id,
          productName: "Nước Cola 350ml",
          quantity: 2,
          price: 10000,
          subtotal: 20000,
        },
      ],
      subtotal: 20000,
      tax: 2000,
      total: 22000,
      paymentMethod: "cash",
      status: "completed",
      createdAt: new Date(Date.now() - 86400000),
    };
    this.orders.set(order1.id, order1);
  }

  // Products
  async getProducts(): Promise<Product[]> {
    return Array.from(this.products.values());
  }

  async getProduct(id: string): Promise<Product | undefined> {
    return this.products.get(id);
  }

  async createProduct(product: Omit<Product, "id">): Promise<Product> {
    const id = randomUUID();
    const newProduct: Product = { ...product, id };
    this.products.set(id, newProduct);
    return newProduct;
  }

  async updateProduct(id: string, product: Partial<Product>): Promise<Product | undefined> {
    const existing = this.products.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...product, id };
    this.products.set(id, updated);
    return updated;
  }

  async deleteProduct(id: string): Promise<boolean> {
    return this.products.delete(id);
  }

  // Inventory
  async getInventoryMovements(): Promise<InventoryMovement[]> {
    return Array.from(this.inventoryMovements.values()).sort(
      (a, b) => (b.timestamp?.getTime() ?? 0) - (a.timestamp?.getTime() ?? 0)
    );
  }

  async createInventoryMovement(
    movement: Omit<InventoryMovement, "id" | "timestamp">
  ): Promise<InventoryMovement> {
    const id = randomUUID();
    const newMovement: InventoryMovement = {
      ...movement,
      id,
      timestamp: new Date(),
    };
    this.inventoryMovements.set(id, newMovement);

    // Update product stock
    const product = await this.getProduct(movement.productId);
    if (product) {
      const stockChange = movement.type === "IN" ? movement.quantity : -movement.quantity;
      await this.updateProduct(movement.productId, {
        currentStock: product.currentStock + stockChange,
      });
    }

    return newMovement;
  }

  // Orders
  async getOrders(): Promise<Order[]> {
    return Array.from(this.orders.values()).sort(
      (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
    );
  }

  async getOrder(id: string): Promise<Order | undefined> {
    return this.orders.get(id);
  }

  async createOrder(order: Omit<Order, "id" | "createdAt">): Promise<Order> {
    const id = `Pospip${Date.now()}`;
    const newOrder: Order = {
      ...order,
      id,
      createdAt: new Date(),
    };
    this.orders.set(id, newOrder);
    return newOrder;
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }
}

export const storage = new MemStorage();
