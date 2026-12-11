import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface Response<T> {
  statusCode: number;
  message: string;
  data: T;
}

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, Response<T> | StreamableFile> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<Response<T> | StreamableFile> {
    const ctx = context.switchToHttp();
    const response = ctx.getResponse();

    return next.handle().pipe(
      map((data) =>
        // Archivos (p. ej. PDFs) se envían tal cual, sin el envoltorio JSON
        data instanceof StreamableFile
          ? data
          : {
              statusCode: response.statusCode,
              message: data?.message ?? 'Success',
              data: data?.data === undefined ? data : data.data,
            },
      ),
    );
  }
}
