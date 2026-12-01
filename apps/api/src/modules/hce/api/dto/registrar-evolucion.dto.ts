import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class RegistrarEvolucionDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsString()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Motivo de consulta' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  motivo!: string;

  @ApiProperty({ description: 'Diagnóstico' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  diagnostico!: string;

  @ApiPropertyOptional({ description: 'Tratamiento indicado' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  tratamiento?: string;

  @ApiPropertyOptional({ description: 'ID del turno asociado' })
  @IsUUID()
  @IsOptional()
  turnoId?: string;

  @ApiPropertyOptional({ description: 'ID de internación asociada' })
  @IsUUID()
  @IsOptional()
  internacionId?: string;
}
