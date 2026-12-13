import { randomUUID } from 'node:crypto';
import { AppError } from '../../shared/errors.js';
import type { Charge, PaymentGateway } from './gateway.js';

const APPROVED = /^mock_ok_[A-Za-z0-9-]{8,80}$/;

/**
 * A stand-in for a payment provider: no money moves. The browser side of the mock decides from
 * the test card or UPI ID whether the token it hands over is an approved or a declined one.
 */
export class MockPaymentGateway implements PaymentGateway {
  readonly provider = 'mock';

  async charge({ token }: Charge) {
    if (typeof token !== 'string' || !APPROVED.test(token)) {
      throw new AppError(402, 'PAYMENT_DECLINED', 'Payment was declined. Try another method');
    }
    return { reference: `PAY-${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}` };
  }

  async refund() {
    return { refundId: `RFND-${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}` };
  }
}
