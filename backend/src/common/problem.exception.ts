import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

export interface ProblemBody {
  title: string;
  status: number;
  code: string;
  detail?: string;
}

/**
 * RFC 7807 problem+json exception matching `components.schemas.Problem` in openapi.yaml.
 */
export class ProblemException extends HttpException {
  public readonly problem: ProblemBody;

  constructor(
    status: HttpStatus | number,
    title: string,
    code: string,
    detail?: string,
  ) {
    const body: ProblemBody = detail
      ? { title, status, code, detail }
      : { title, status, code };
    super(body, status);
    this.problem = body;
  }
}

@Catch(ProblemException)
export class ProblemExceptionFilter implements ExceptionFilter {
  catch(exception: ProblemException, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    response
      .status(exception.getStatus())
      .type('application/problem+json')
      .json(exception.problem);
  }
}
