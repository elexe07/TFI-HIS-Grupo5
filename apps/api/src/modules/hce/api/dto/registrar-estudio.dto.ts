import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import type { TipoEstudio } from '../../domain/estudio';

export class RegistrarEstudioDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsString()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Tipo de estudio', enum: ['LABORATORIO', 'IMAGEN', 'OTRO'] })
  @IsEnum(['LABORATORIO', 'IMAGEN', 'OTRO'])
  tipo!: TipoEstudio;

  @ApiProperty({ description: 'Descripción del estudio' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  descripcion!: string;

  @ApiProperty({ description: 'Fecha de realización (ISO 8601)' })
  @IsDateString()
  @IsNotEmpty()
  fecha!: string;

  @ApiPropertyOptional({ description: 'Resultado del estudio' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  resultado?: string;
}
