import { Controller, Get, Post, Patch, Param, Body, Query, Ip } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BookingService } from './booking.service';
import { CreateBookingDto, RescheduleBookingDto, CancelBookingDto, RecordConsentDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { Roles } from '@/common/decorators/roles.decorator';

@ApiTags('Booking')
@ApiBearerAuth()
@Controller('mobile/booking')
@Roles('Regular_User', 'Regular_User_Admin')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Get('services')
  @ApiOperation({ summary: "Get available services for the employee's account" })
  async getServices(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getServices(employeeId);
  }

  @Get('counselors')
  @ApiOperation({ summary: 'Get available counselors, optionally filtered by service code' })
  @ApiQuery({ name: 'serviceCode', required: false })
  async getCounselors(@Query('serviceCode') serviceCode?: string) {
    return this.bookingService.getCounselors(serviceCode);
  }

  @Get('sessions/past')
  @ApiOperation({ summary: 'Get past session history for the current employee' })
  async getPastSessions(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getPastSessions(employeeId);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Get session details by ID' })
  async getSessionById(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') employeeId: string,
  ) {
    return this.bookingService.getSessionById(id, employeeId);
  }

  @Post('consent')
  @ApiOperation({ summary: 'Record data privacy consent before booking' })
  async recordConsent(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: RecordConsentDto,
    @Ip() ip: string,
  ) {
    return this.bookingService.recordConsent(employeeId, dto, ip);
  }

  @Get('consent')
  @ApiOperation({ summary: 'Get current consent status' })
  async getConsentStatus(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getConsentStatus(employeeId);
  }

  @Get('available-slots')
  @ApiOperation({ summary: 'Get available booking slots for a provider on a date' })
  async getAvailableSlots(@Query('providerId') providerId: string, @Query('date') date: string) {
    return this.bookingService.getAvailableSlots(providerId, date);
  }

  @Get('my-bookings')
  @ApiOperation({ summary: 'Get all bookings for the current employee' })
  async getMyBookings(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getMyBookings(employeeId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new booking' })
  async createBooking(@CurrentUser('sub') employeeId: string, @Body() dto: CreateBookingDto) {
    return this.bookingService.createBooking(employeeId, dto);
  }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule a booking' })
  async reschedule(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') employeeId: string,
    @Body() dto: RescheduleBookingDto,
  ) {
    return this.bookingService.reschedule(id, employeeId, dto);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel a booking' })
  async cancel(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') employeeId: string,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingService.cancel(id, employeeId, dto);
  }
}
