export interface ApiResponse<T> {
  data: T;
  meta?: {
    requestId: string;
  };
  success?: boolean;
  message?: string;
  errorCode?: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta: {
    requestId: string;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination?: PaginationMeta;
  total?: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
}
