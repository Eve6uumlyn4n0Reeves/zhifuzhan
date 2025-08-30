import { Injectable, Inject, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { eq, like, and, count, desc, gte, lte, inArray, isNull } from 'drizzle-orm';
import { 
  Database, 
  categories,
  products,
  productImages,
  productVariants,
  Category,
  NewCategory,
  Product,
  NewProduct,
  ProductImage,
  NewProductImage,
  ProductVariant,
  NewProductVariant
} from '@payment-platform/database';
import { DATABASE_CONNECTION } from '../database/database.module';
import { 
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateProductDto,
  UpdateProductDto,
  ProductQueryDto,
  CategoryQueryDto,
  ProductStatus
} from './dto/product.dto';
import { PaginatedResponse } from '@payment-platform/shared';

@Injectable()
export class ProductsService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
  ) {}

  // ==================== 分类管理 ====================

  async findCategories(query: CategoryQueryDto): Promise<PaginatedResponse<Category>> {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      parentId, 
      isActive,
      sort 
    } = query;
    const offset = (page - 1) * limit;

    // 构建查询条件
    const conditions = [];
    
    if (search) {
      conditions.push(like(categories.name, `%${search}%`));
    }
    
    if (parentId !== undefined) {
      if (parentId) {
        conditions.push(eq(categories.parentId, parentId));
      } else {
        conditions.push(isNull(categories.parentId));
      }
    }
    
    if (isActive !== undefined) {
      conditions.push(eq(categories.isActive, isActive));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 查询数据
    const [categoryList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(categories)
        .where(whereClause)
        .orderBy(desc(categories.sortOrder), desc(categories.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(categories)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: categoryList,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      meta: {
        requestId: '',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
      },
    };
  }

  async findCategoryById(id: string): Promise<Category> {
    const category = await this.db
      .select()
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);

    if (!category[0]) {
      throw new NotFoundException('Category not found');
    }

    return category[0];
  }

  async createCategory(createDto: CreateCategoryDto): Promise<Category> {
    // 检查slug是否已存在
    const existingCategory = await this.db
      .select()
      .from(categories)
      .where(eq(categories.slug, createDto.slug))
      .limit(1);

    if (existingCategory[0]) {
      throw new ConflictException('Category slug already exists');
    }

    // 验证父分类存在
    if (createDto.parentId) {
      await this.findCategoryById(createDto.parentId);
    }

    const newCategory: NewCategory = {
      name: createDto.name,
      slug: createDto.slug,
      description: createDto.description || null,
      parentId: createDto.parentId || null,
      sortOrder: createDto.sortOrder ?? 0,
      isActive: createDto.isActive ?? true,
    };

    const [createdCategory] = await this.db.insert(categories).values(newCategory).returning();

    if (!createdCategory) {
      throw new BadRequestException('Failed to create category');
    }

    return createdCategory;
  }

  async updateCategory(id: string, updateDto: UpdateCategoryDto): Promise<Category> {
    const existingCategory = await this.findCategoryById(id);

    // 检查slug冲突
    if (updateDto.slug && updateDto.slug !== existingCategory.slug) {
      const slugExists = await this.db
        .select()
        .from(categories)
        .where(eq(categories.slug, updateDto.slug))
        .limit(1);

      if (slugExists[0]) {
        throw new ConflictException('Category slug already exists');
      }
    }

    // 验证父分类存在
    if (updateDto.parentId) {
      await this.findCategoryById(updateDto.parentId);
    }

    const updateData = {
      ...updateDto,
      updatedAt: new Date(),
    };

    const [updatedCategory] = await this.db
      .update(categories)
      .set(updateData)
      .where(eq(categories.id, id))
      .returning();

    if (!updatedCategory) {
      throw new BadRequestException('Failed to update category');
    }

    return updatedCategory;
  }

  async deleteCategory(id: string): Promise<void> {
    const category = await this.findCategoryById(id);

    // 检查是否有子分类
    const childCategories = await this.db
      .select()
      .from(categories)
      .where(eq(categories.parentId, id))
      .limit(1);

    if (childCategories[0]) {
      throw new BadRequestException('Cannot delete category with child categories');
    }

    // 检查是否有关联商品
    const relatedProducts = await this.db
      .select()
      .from(products)
      .where(eq(products.categoryId, id))
      .limit(1);

    if (relatedProducts[0]) {
      throw new BadRequestException('Cannot delete category with associated products');
    }

    const result = await this.db
      .delete(categories)
      .where(eq(categories.id, id))
      .returning();

    if (!result[0]) {
      throw new NotFoundException('Category not found');
    }
  }

  // ==================== 商品管理 ====================

  async findProducts(query: ProductQueryDto): Promise<PaginatedResponse<Product & { images: ProductImage[]; variants: ProductVariant[] }>> {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      categoryId, 
      status, 
      isFeatured,
      isDigital,
      minPrice,
      maxPrice,
      tags,
      sort 
    } = query;
    const offset = (page - 1) * limit;

    // 构建查询条件
    const conditions = [];
    
    if (search) {
      conditions.push(
        like(products.name, `%${search}%`),
        like(products.description, `%${search}%`),
        like(products.sku, `%${search}%`)
      );
    }
    
    if (categoryId) {
      conditions.push(eq(products.categoryId, categoryId));
    }
    
    if (status) {
      conditions.push(eq(products.status, status));
    }
    
    if (isFeatured !== undefined) {
      conditions.push(eq(products.isFeatured, isFeatured));
    }
    
    if (isDigital !== undefined) {
      conditions.push(eq(products.isDigital, isDigital));
    }
    
    if (minPrice !== undefined) {
      conditions.push(gte(products.price, minPrice.toString()));
    }
    
    if (maxPrice !== undefined) {
      conditions.push(lte(products.price, maxPrice.toString()));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 查询商品
    const [productList, totalResult] = await Promise.all([
      this.db
        .select()
        .from(products)
        .where(whereClause)
        .orderBy(desc(products.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: count() })
        .from(products)
        .where(whereClause),
    ]);

    // 查询商品图片和变体
    const productIds = productList.map(product => product.id);
    const [images, variants] = await Promise.all([
      productIds.length > 0 ? this.db
        .select()
        .from(productImages)
        .where(inArray(productImages.productId, productIds)) : [],
      productIds.length > 0 ? this.db
        .select()
        .from(productVariants)
        .where(inArray(productVariants.productId, productIds)) : [],
    ]);

    // 组装数据
    const productsWithDetails = productList.map(product => ({
      ...product,
      images: images.filter(image => image.productId === product.id),
      variants: variants.filter(variant => variant.productId === product.id),
    }));

    const total = totalResult[0]?.count || 0;
    const totalPages = Math.ceil(total / limit);

    return {
      success: true,
      data: productsWithDetails,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      meta: {
        requestId: '',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
      },
    };
  }

  async findProductById(id: string): Promise<Product & { images: ProductImage[]; variants: ProductVariant[] }> {
    const product = await this.db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (!product[0]) {
      throw new NotFoundException('Product not found');
    }

    const [images, variants] = await Promise.all([
      this.db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, id)),
      this.db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, id)),
    ]);

    return {
      ...product[0],
      images,
      variants,
    };
  }

  async findProductBySlug(slug: string): Promise<Product & { images: ProductImage[]; variants: ProductVariant[] }> {
    const product = await this.db
      .select()
      .from(products)
      .where(eq(products.slug, slug))
      .limit(1);

    if (!product[0]) {
      throw new NotFoundException('Product not found');
    }

    const [images, variants] = await Promise.all([
      this.db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, product[0].id)),
      this.db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, product[0].id)),
    ]);

    return {
      ...product[0],
      images,
      variants,
    };
  }

  async createProduct(createDto: CreateProductDto): Promise<Product & { images: ProductImage[]; variants: ProductVariant[] }> {
    // 检查slug和sku是否已存在
    const [existingSlug, existingSku] = await Promise.all([
      this.db.select().from(products).where(eq(products.slug, createDto.slug)).limit(1),
      this.db.select().from(products).where(eq(products.sku, createDto.sku)).limit(1),
    ]);

    if (existingSlug[0]) {
      throw new ConflictException('Product slug already exists');
    }

    if (existingSku[0]) {
      throw new ConflictException('Product SKU already exists');
    }

    // 验证分类存在
    if (createDto.categoryId) {
      await this.findCategoryById(createDto.categoryId);
    }

    const newProduct: NewProduct = {
      name: createDto.name,
      slug: createDto.slug,
      description: createDto.description || null,
      shortDescription: createDto.shortDescription || null,
      sku: createDto.sku,
      categoryId: createDto.categoryId || null,
      price: createDto.price.toString(),
      originalPrice: createDto.originalPrice?.toString() || null,
      costPrice: createDto.costPrice?.toString() || null,
      stockQuantity: createDto.stockQuantity ?? 0,
      lowStockThreshold: createDto.lowStockThreshold ?? 10,
      trackInventory: createDto.trackInventory ?? true,
      weight: createDto.weight?.toString() || null,
      dimensions: createDto.dimensions || null,
      status: createDto.status ?? ProductStatus.DRAFT,
      isDigital: createDto.isDigital ?? false,
      isFeatured: createDto.isFeatured ?? false,
      metaTitle: createDto.metaTitle || null,
      metaDescription: createDto.metaDescription || null,
      tags: createDto.tags ? JSON.stringify(createDto.tags) : null,
    };

    const [createdProduct] = await this.db.insert(products).values(newProduct).returning();

    if (!createdProduct) {
      throw new BadRequestException('Failed to create product');
    }

    // 创建商品图片
    const images: ProductImage[] = [];
    if (createDto.images && createDto.images.length > 0) {
      const imageData = createDto.images.map(img => ({
        productId: createdProduct.id,
        url: img.url,
        altText: img.altText || null,
        sortOrder: img.sortOrder ?? 0,
        isPrimary: img.isPrimary ?? false,
      }));

      const createdImages = await this.db.insert(productImages).values(imageData).returning();
      images.push(...createdImages);
    }

    // 创建商品变体
    const variants: ProductVariant[] = [];
    if (createDto.variants && createDto.variants.length > 0) {
      const variantData = createDto.variants.map(variant => ({
        productId: createdProduct.id,
        name: variant.name,
        sku: variant.sku,
        price: variant.price.toString(),
        originalPrice: variant.originalPrice?.toString() || null,
        stockQuantity: variant.stockQuantity ?? 0,
        attributes: variant.attributes ? JSON.stringify(variant.attributes) : null,
        imageUrl: variant.imageUrl || null,
        isActive: variant.isActive ?? true,
        sortOrder: variant.sortOrder ?? 0,
      }));

      const createdVariants = await this.db.insert(productVariants).values(variantData).returning();
      variants.push(...createdVariants);
    }

    return {
      ...createdProduct,
      images,
      variants,
    };
  }

  async updateProduct(id: string, updateDto: UpdateProductDto): Promise<Product> {
    const existingProduct = await this.findProductById(id);

    // 检查slug和sku冲突
    if (updateDto.slug && updateDto.slug !== existingProduct.slug) {
      const slugExists = await this.db
        .select()
        .from(products)
        .where(eq(products.slug, updateDto.slug))
        .limit(1);

      if (slugExists[0]) {
        throw new ConflictException('Product slug already exists');
      }
    }

    if (updateDto.sku && updateDto.sku !== existingProduct.sku) {
      const skuExists = await this.db
        .select()
        .from(products)
        .where(eq(products.sku, updateDto.sku))
        .limit(1);

      if (skuExists[0]) {
        throw new ConflictException('Product SKU already exists');
      }
    }

    // 验证分类存在
    if (updateDto.categoryId) {
      await this.findCategoryById(updateDto.categoryId);
    }

    const updateData: any = {
      ...updateDto,
      price: updateDto.price?.toString(),
      originalPrice: updateDto.originalPrice?.toString(),
      costPrice: updateDto.costPrice?.toString(),
      weight: updateDto.weight?.toString(),
      tags: updateDto.tags ? JSON.stringify(updateDto.tags) : undefined,
      updatedAt: new Date(),
    };

    // 移除undefined值
    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined) {
        delete updateData[key];
      }
    });

    const [updatedProduct] = await this.db
      .update(products)
      .set(updateData)
      .where(eq(products.id, id))
      .returning();

    if (!updatedProduct) {
      throw new BadRequestException('Failed to update product');
    }

    return updatedProduct;
  }

  async deleteProduct(id: string): Promise<void> {
    const product = await this.findProductById(id);

    // TODO: 检查是否有关联订单

    const result = await this.db
      .delete(products)
      .where(eq(products.id, id))
      .returning();

    if (!result[0]) {
      throw new NotFoundException('Product not found');
    }
  }

  // ==================== 商品变体管理 ====================

  async findVariantById(id: string): Promise<ProductVariant> {
    const variant = await this.db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, id))
      .limit(1);

    if (!variant[0]) {
      throw new NotFoundException('Product variant not found');
    }

    return variant[0];
  }

  async updateVariant(id: string, updateData: Partial<NewProductVariant>): Promise<ProductVariant> {
    const existingVariant = await this.findVariantById(id);

    const [updatedVariant] = await this.db
      .update(productVariants)
      .set({
        ...updateData,
        updatedAt: new Date(),
      })
      .where(eq(productVariants.id, id))
      .returning();

    if (!updatedVariant) {
      throw new BadRequestException('Failed to update variant');
    }

    return updatedVariant;
  }

  async deleteVariant(id: string): Promise<void> {
    const variant = await this.findVariantById(id);

    const result = await this.db
      .delete(productVariants)
      .where(eq(productVariants.id, id))
      .returning();

    if (!result[0]) {
      throw new NotFoundException('Variant not found');
    }
  }
}
