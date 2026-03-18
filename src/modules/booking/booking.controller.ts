import { Controller, Get, Post, Patch, Param, Body, Query, Ip } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BookingService } from './booking.service';
import { CreateBookingDto, RescheduleBookingDto, CancelBookingDto, RecordConsentDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';

@ApiTags('Booking')
@ApiBearerAuth()
@Controller('mobile/booking')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Get('services')
  @RequirePermission('mobile_scheduler', 'read')
  @ApiOperation({ summary: "Get available services for the employee's account" })
  async getServices(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getServices(employeeId);
  }

  @Get('counselors')
  @RequirePermission('mobile_scheduler', 'read')
  @ApiOperation({ summary: 'Get available counselors, optionally filtered by service code' })
  @ApiQuery({ name: 'serviceCode', required: false })
  async getCounselors(@Query('serviceCode') serviceCode?: string) {
    return this.bookingService.getCounselors(serviceCode);
  }

  // Intentional split: history list lives under mobile_client_history so that
  // roles granted only history access can see the list without booking capability.
  @Get('sessions/past')
  @RequirePermission('mobile_client_history', 'read')
  @ApiOperation({ summary: 'Get past session history for the current employee' })
  async getPastSessions(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getPastSessions(employeeId);
  }

  // Session detail is gated on mobile_scheduler (not mobile_client_history) because
  // drilling into a specific session is part of the booking/scheduling workflow,
  // not the history read-only view. A user with only mobile_client_history can see
  // the list but not navigate into the detail — by design.
  @Get('sessions/:id')
  @RequirePermission('mobile_scheduler', 'read')
  @ApiOperation({ summary: 'Get session details by ID' })
  async getSessionById(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') employeeId: string,
  ) {
    return this.bookingService.getSessionById(id, employeeId);
  }

  @Post('consent')
  @RequirePermission('mobile_client_portal', 'create')
  @ApiOperation({ summary: 'Record data privacy consent before booking' })
  async recordConsent(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: RecordConsentDto,
    @Ip() ip: string,
  ) {
    return this.bookingService.recordConsent(employeeId, dto, ip);
  }

  @Get('consent')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get current consent status' })
  async getConsentStatus(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getConsentStatus(employeeId);
  }

  @Get('available-slots')
  @RequirePermission('mobile_scheduler', 'read')
  @ApiOperation({ summary: 'Get available booking slots for a provider on a date' })
  async getAvailableSlots(@Query('providerId') providerId: string, @Query('date') date: string) {
    return this.bookingService.getAvailableSlots(providerId, date);
  }

  @Get('my-bookings')
  @RequirePermission('mobile_scheduler', 'read')
  @ApiOperation({ summary: 'Get all bookings for the current employee' })
  async getMyBookings(@CurrentUser('sub') employeeId: string) {
    return this.bookingService.getMyBookings(employeeId);
  }

  @Post()
  @RequirePermission('mobile_scheduler', 'create')
  @ApiOperation({ summary: 'Create a new booking' })
  async createBooking(@CurrentUser('sub') employeeId: string, @Body() dto: CreateBookingDto) {
    return this.bookingService.createBooking(employeeId, dto);
  }

  @Patch(':id/reschedule')
  @RequirePermission('mobile_scheduler', 'update')
  @ApiOperation({ summary: 'Reschedule a booking' })
  async reschedule(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') employeeId: string,
    @Body() dto: RescheduleBookingDto,
  ) {
    return this.bookingService.reschedule(id, employeeId, dto);
  }

  @Patch(':id/cancel')
  @RequirePermission('mobile_scheduler', 'update')
  @ApiOperation({ summary: 'Cancel a booking' })
  async cancel(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('sub') employeeId: string,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingService.cancel(id, employeeId, dto);
  }
}
