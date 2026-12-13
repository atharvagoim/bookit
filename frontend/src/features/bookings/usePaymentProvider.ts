import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/endpoints';

/**
 * Which checkout to show. Asked when a booking page opens, so the answer is there by the time of
 * paying. If it cannot be had, the mock is assumed: the server refuses it if that is wrong.
 */
export function usePaymentProvider() {
  const config = useQuery({
    queryKey: ['payment-config'],
    queryFn: api.paymentConfig,
    retry: false,
    staleTime: Infinity,
  });
  return config.isPending ? undefined : (config.data?.provider ?? 'mock');
}
