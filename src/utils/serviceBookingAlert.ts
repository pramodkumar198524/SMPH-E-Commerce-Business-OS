import type {
  OrderAlertRecipient,
  OrderAutoAlertConfig,
  ServiceBooking,
} from '../types/commerce';
import { buildWhatsAppLink, formatINR } from './commerceCore';
import {
  buildSmsAlertLink,
  dispatchOrderAlertNotifications,
  type DispatchOrderAlertResponse,
  isValidAlertPhone,
  normalizeOrderAutoAlertConfig,
} from './orderAutoAlert';

function normalizePhoneDigits(raw: string): string {
  return String(raw || '').replace(/\D/g, '');
}

export function formatServiceBookingAlertSms(
  booking: ServiceBooking,
  storeName: string,
  hi = true,
): string {
  const slotText = [booking.preferredDate, booking.timeSlot].filter(Boolean).join(' · ') || '—';
  const addrText =
    [booking.address, booking.city, booking.state, booking.pincode].filter(Boolean).join(', ') || '—';
  const paymentLabel =
    booking.paymentOption === 'upi_full'
      ? hi
        ? 'UPI पूरा'
        : 'UPI Full'
      : booking.paymentOption === 'upi_visit_first'
        ? hi
          ? 'UPI विज़िट पहले'
          : 'UPI Visit First'
        : 'COD';

  const lines = hi
    ? [
        `नई सर्विस बुकिंग! | ${storeName}`,
        `बुकिंग ID: ${booking.id.toUpperCase()}`,
        `सर्विस: ${booking.serviceName}`,
        `ग्राहक: ${booking.customerName} (${booking.customerPhone || '—'})`,
        `समय: ${slotText}`,
        `पता: ${addrText}`,
        `कुल राशि: ${formatINR(booking.price)} (${paymentLabel})`,
        ...(booking.balanceDue && booking.balanceDue > 0
          ? [`बाकी राशि: ${formatINR(booking.balanceDue)}`]
          : []),
        ...(booking.upiUtr ? [`UPI UTR: ${booking.upiUtr}`] : []),
        ...(booking.customerNote ? [`नोट: ${booking.customerNote}`] : []),
      ]
    : [
        `New Service Booking! | ${storeName}`,
        `Booking ID: ${booking.id.toUpperCase()}`,
        `Service: ${booking.serviceName}`,
        `Customer: ${booking.customerName} (${booking.customerPhone || '—'})`,
        `Slot: ${slotText}`,
        `Address: ${addrText}`,
        `Total: ${formatINR(booking.price)} (${paymentLabel})`,
        ...(booking.balanceDue && booking.balanceDue > 0
          ? [`Balance Due: ${formatINR(booking.balanceDue)}`]
          : []),
        ...(booking.upiUtr ? [`UPI UTR: ${booking.upiUtr}`] : []),
        ...(booking.customerNote ? [`Note: ${booking.customerNote}`] : []),
      ];

  return lines.join('\n').slice(0, 880);
}

export function buildServiceBookingOwnerSmsLink(
  ownerPhone: string,
  booking: ServiceBooking,
  storeName: string,
  hi = true,
): string {
  if (!ownerPhone) return '';
  return buildSmsAlertLink(ownerPhone, formatServiceBookingAlertSms(booking, storeName, hi));
}

export function buildServiceBookingOwnerWhatsAppLink(
  ownerPhone: string,
  booking: ServiceBooking,
  storeName: string,
  hi = true,
): string {
  if (!ownerPhone) return '';
  return buildWhatsAppLink(ownerPhone, formatServiceBookingAlertSms(booking, storeName, hi));
}

export function buildServiceBookingAlertConfigWithOwnerPhone(
  baseConfig: OrderAutoAlertConfig,
  ownerPhone?: string,
): { config: OrderAutoAlertConfig; smsTargetCount: number; emailTargetCount: number } {
  const normalized = normalizeOrderAutoAlertConfig(baseConfig);
  const recipients: OrderAlertRecipient[] = [...normalized.recipients];
  const seenPhones = new Set(
    recipients
      .filter((r) => r.channel === 'sms' && r.enabled)
      .map((r) => normalizePhoneDigits(r.value))
      .filter(Boolean),
  );

  const cleanOwnerPhone = String(ownerPhone || '').trim();
  const ownerDigits = normalizePhoneDigits(cleanOwnerPhone);
  if (cleanOwnerPhone && isValidAlertPhone(cleanOwnerPhone) && !seenPhones.has(ownerDigits)) {
    recipients.push({
      id: 'owner_store_mobile',
      label: 'Store Mobile',
      channel: 'sms',
      value: cleanOwnerPhone,
      enabled: true,
    });
    seenPhones.add(ownerDigits);
  }

  const smsTargetCount = seenPhones.size;
  const emailTargetCount = normalized.emailAlertsEnabled
    ? recipients.filter((r) => r.channel === 'email' && r.enabled).length
    : 0;

  return {
    config: {
      ...normalized,
      smsAlertsEnabled: true,
      recipients,
    },
    smsTargetCount,
    emailTargetCount,
  };
}

export async function dispatchServiceBookingMobileAlert(params: {
  booking: ServiceBooking;
  storeName: string;
  baseConfig: OrderAutoAlertConfig;
  ownerPhone?: string;
  authToken?: string;
  isTest?: boolean;
}): Promise<DispatchOrderAlertResponse> {
  const { booking, storeName, baseConfig, ownerPhone, authToken, isTest } = params;
  const { config } = buildServiceBookingAlertConfigWithOwnerPhone(baseConfig, ownerPhone);
  const messageText = formatServiceBookingAlertSms(booking, storeName, true);
  const bookingRef = `SRV-${booking.id.toUpperCase()}`;

  return dispatchOrderAlertNotifications({
    config: {
      ...config,
      messageTemplate: messageText,
    },
    authToken,
    subject: `${isTest ? 'टेस्ट ' : ''}नई सर्विस बुकिंग: ${booking.serviceName} (${booking.customerName})`,
    order: {
      orderNumber: bookingRef,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      address: [booking.address, booking.city, booking.state].filter(Boolean).join(', '),
      pincode: booking.pincode,
      paymentMethod: booking.paymentOption || 'cod',
      grandTotal: booking.price,
      storeName,
      trigger: isTest ? 'test' : 'new_order',
      items: [
        {
          productId: booking.serviceId,
          sku: 'SERVICE',
          name: booking.serviceName,
          hsnCode: '9987',
          qty: 1,
          price: booking.price,
          gstRate: 0,
          lineTotal: booking.price,
        },
      ],
    },
  });
}
