import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RegistrarEvolucionDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsUUID()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Motivo de consulta' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  motivo!: string;

  @ApiProperty({ description: 'Diagnóstico' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  diagnostico!: string;

  @ApiPropertyOptional({ description: 'Tratamiento indicado' })
  @Transform(trim)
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
