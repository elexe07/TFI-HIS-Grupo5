import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class ListarIndicacionesDto {
  @ApiPropertyOptional({
    example: 'b0000000-0000-0000-0000-000000000001',
    description: 'Filtrar por ID de internación',
  })
  @IsOptional()
  @IsUUID()
  internacionId?: string;

  @ApiPropertyOptional({
    example: 'a0000000-0000-0000-0000-000000000001',
    description: 'Filtrar por ID de paciente',
  })
  @IsOptional()
  @IsUUID()
  pacienteId?: string;

  @ApiPropertyOptional({
    example: '2026-10-23',
    description: 'Filtrar por fecha específica (YYYY-MM-DD o ISO)',
  })
  @IsOptional()
  @IsDateString()
  fecha?: string;

  @ApiPropertyOptional({
    example: 100,
    description: 'Cantidad máxima de registros a retornar (1 a 200)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Cantidad de registros a omitir para paginación',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
