import { 
  Controller, 
  Get, 
  Post, 
  Put, 
  Delete,
  Param, 
  Body, 
  Query,
  HttpCode,
  HttpStatus,
  UseGuards
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { 
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateProductDto,
  UpdateProductDto,
  ProductQueryDto,
  CategoryQueryDto,
  ProductParamDto,
  CategoryParamDto,
  VariantParamDto
} from './dto/product.dto';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { 
  Public, 
  RequireProductManagement,
  Permissions
} from '../auth/decorators/auth.decorators';
import { Permission } from '../auth/dto/auth.dto';

@Controller('products')
@UseGuards(AuthGuard, RolesGuard, PermissionsGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // ==================== 分类管理 ====================

  @Get('categories')
  @Public()
  async getCategories(@Query() query: CategoryQueryDto) {
    return this.productsService.findCategories(query);
  }

  @Post('categories')
  @RequireProductManagement()
  @HttpCode(HttpStatus.CREATED)
  async createCategory(@Body() createDto: CreateCategoryDto) {
    return this.productsService.createCategory(createDto);
  }

  @Get('categories/:id')
  @Public()
  async getCategory(@Param() params: CategoryParamDto) {
    return this.productsService.findCategoryById(params.id);
  }

  @Put('categories/:id')
  @RequireProductManagement()
  async updateCategory(
    @Param() params: CategoryParamDto,
    @Body() updateDto: UpdateCategoryDto
  ) {
    return this.productsService.updateCategory(params.id, updateDto);
  }

  @Delete('categories/:id')
  @RequireProductManagement()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCategory(@Param() params: CategoryParamDto) {
    await this.productsService.deleteCategory(params.id);
  }

  // ==================== 商品管理 ====================

  @Get()
  @Public()
  async getProducts(@Query() query: ProductQueryDto) {
    return this.productsService.findProducts(query);
  }

  @Post()
  @RequireProductManagement()
  @HttpCode(HttpStatus.CREATED)
  async createProduct(@Body() createDto: CreateProductDto) {
    return this.productsService.createProduct(createDto);
  }

  @Get('featured')
  @Public()
  async getFeaturedProducts(@Query() query: ProductQueryDto) {
    return this.productsService.findProducts({ ...query, isFeatured: true });
  }

  @Get('slug/:slug')
  @Public()
  async getProductBySlug(@Param('slug') slug: string) {
    return this.productsService.findProductBySlug(slug);
  }

  @Get(':id')
  @Public()
  async getProduct(@Param() params: ProductParamDto) {
    return this.productsService.findProductById(params.id);
  }

  @Put(':id')
  @RequireProductManagement()
  async updateProduct(
    @Param() params: ProductParamDto,
    @Body() updateDto: UpdateProductDto
  ) {
    return this.productsService.updateProduct(params.id, updateDto);
  }

  @Delete(':id')
  @RequireProductManagement()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteProduct(@Param() params: ProductParamDto) {
    await this.productsService.deleteProduct(params.id);
  }

  // ==================== 商品变体管理 ====================

  @Get(':id/variants')
  @Public()
  async getProductVariants(@Param() params: ProductParamDto) {
    const product = await this.productsService.findProductById(params.id);
    return product.variants;
  }

  @Put('variants/:id')
  @RequireProductManagement()
  async updateVariant(
    @Param() params: VariantParamDto,
    @Body() updateData: any
  ) {
    return this.productsService.updateVariant(params.id, updateData);
  }

  @Delete('variants/:id')
  @RequireProductManagement()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteVariant(@Param() params: VariantParamDto) {
    await this.productsService.deleteVariant(params.id);
  }

  // ==================== 商品搜索和筛选 ====================

  @Get('search/:term')
  @Public()
  async searchProducts(
    @Param('term') term: string,
    @Query() query: ProductQueryDto
  ) {
    return this.productsService.findProducts({ ...query, search: term });
  }

  @Get('category/:categoryId/products')
  @Public()
  async getProductsByCategory(
    @Param('categoryId') categoryId: string,
    @Query() query: ProductQueryDto
  ) {
    return this.productsService.findProducts({ ...query, categoryId });
  }

  // ==================== 商品管理操作 ====================

  @Post(':id/duplicate')
  @RequireProductManagement()
  @HttpCode(HttpStatus.CREATED)
  async duplicateProduct(@Param() params: ProductParamDto) {
    // TODO: 实现商品复制功能
    return { message: 'Product duplication not implemented yet' };
  }

  @Post(':id/toggle-featured')
  @RequireProductManagement()
  @HttpCode(HttpStatus.OK)
  async toggleFeatured(@Param() params: ProductParamDto) {
    // TODO: 实现切换推荐状态
    return { message: 'Toggle featured not implemented yet' };
  }

  @Post(':id/toggle-status')
  @RequireProductManagement()
  @HttpCode(HttpStatus.OK)
  async toggleStatus(@Param() params: ProductParamDto) {
    // TODO: 实现切换商品状态
    return { message: 'Toggle status not implemented yet' };
  }

  // ==================== 商品统计 ====================

  @Get('stats/overview')
  @Permissions(Permission.PRODUCT_READ)
  async getProductStats() {
    // TODO: 实现商品统计
    return { message: 'Product stats not implemented yet' };
  }
}
