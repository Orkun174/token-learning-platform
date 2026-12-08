import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { ProblemException, ProblemExceptionFilter } from './problem.exception';

describe('ProblemException and ProblemExceptionFilter', () => {
  it('omits detail when none is given', () => {
    expect(
      new ProblemException(HttpStatus.NOT_FOUND, 'Not found', 'NOT_FOUND')
        .problem,
    ).toEqual({ title: 'Not found', status: 404, code: 'NOT_FOUND' });
  });

  it('writes the problem as application/problem+json with its status', () => {
    const response = {
      status: jest.fn().mockReturnThis(),
      type: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    const host = {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost;

    new ProblemExceptionFilter().catch(
      new ProblemException(
        HttpStatus.CONFLICT,
        'Insufficient tokens',
        'INSUFFICIENT_TOKENS',
        'Available token balance is lower than the lesson price',
      ),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.type).toHaveBeenCalledWith('application/problem+json');
    expect(response.json).toHaveBeenCalledWith({
      title: 'Insufficient tokens',
      status: 409,
      code: 'INSUFFICIENT_TOKENS',
      detail: 'Available token balance is lower than the lesson price',
    });
  });
});
