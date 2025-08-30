import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Param,
  Body,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import {
  CreateOrderDto,
  UpdateOrderDto,
  OrderQueryDto,
  OrderParamDto,
  UpdateOrderStatusDto,
  ConfirmOrderDto,
  CancelOrderDto
} from './dto/order.dto';
// import { RateLimit, RateLimitPresets, RateLimitGuard } from '@payment-platform/auth';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  async getOrders(@Query() query: OrderQueryDto) {
    return this.ordersService.findMany(query);
  }

  @Post()
  @UseGuards(RateLimitGuard)
  @RateLimit({
    windowMs: 60 * 1000, // 1分钟
    max: 10, // 每分钟最多10个订单
    message: '订单创建过于频繁，请稍后再试',
  })
  @HttpCode(HttpStatus.CREATED)
  async createOrder(
    @Body() createOrderDto: CreateOrderDto,
    @Headers('idempotency-key') idempotencyKey?: string
  ) {
    return this.ordersService.create(createOrderDto, undefined, idempotencyKey);
  }

  @Get(':id')
  async getOrder(@Param() params: OrderParamDto) {
    return this.ordersService.findById(params.id);
  }

  @Get('number/:orderNumber')
  async getOrderByNumber(@Param('orderNumber') orderNumber: string) {
    return this.ordersService.findByOrderNumber(orderNumber);
  }

  @Patch(':id/status')
  async updateOrderStatus(
    @Param() params: OrderParamDto,
    @Body() updateStatusDto: UpdateOrderStatusDto
  ) {
    return this.ordersService.updateStatus(params.id, updateStatusDto);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmOrder(
    @Param() params: OrderParamDto,
    @Body() confirmDto: ConfirmOrderDto
  ) {
    return this.ordersService.confirm(params.id, confirmDto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelOrder(
    @Param() params: OrderParamDto,
    @Body() cancelDto: CancelOrderDto
  ) {
    return this.ordersService.cancel(params.id, cancelDto);
  }

  // 获取订单状态历史
  @Get(':id/history')
  async getOrderHistory(@Param() params: OrderParamDto) {
    // TODO: 实现获取订单状态历史
    return { message: 'Order history endpoint - to be implemented' };
  }

  // 获取用户的订单
  @Get('user/:userId')
  async getUserOrders(
    @Param('userId') userId: string,
    @Query() query: OrderQueryDto
  ) {
    return this.ordersService.findMany({ ...query, userId });
  }
}
