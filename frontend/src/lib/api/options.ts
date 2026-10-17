import { useQuery } from '@tanstack/react-query'

import { customersApi, farmersApi, productsApi } from '@/lib/api/resources'

/** Reference-data option lists for pickers (bounded, cached, active only). */
export const useFarmerOptions = () =>
  useQuery({
    queryKey: ['farmers', { options: true }],
    queryFn: ({ signal }) => farmersApi.list({ page_size: 200, is_active: true }, signal),
    staleTime: 5 * 60_000,
  })

export const useCustomerOptionList = () =>
  useQuery({
    queryKey: ['customers', { options: true }],
    queryFn: ({ signal }) => customersApi.list({ page_size: 200, is_active: true }, signal),
    staleTime: 5 * 60_000,
  })

export const useProductOptionList = (params: Record<string, unknown> = {}) =>
  useQuery({
    queryKey: ['products', { options: true, ...params }],
    queryFn: ({ signal }) => productsApi.list({ page_size: 200, is_active: true, ...params }, signal),
    staleTime: 5 * 60_000,
  })
