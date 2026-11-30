import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import type { TipoEstudio } from '../../domain/estudio';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RegistrarEstudioDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsUUID()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Tipo de estudio', enum: ['LABORATORIO', 'IMAGEN', 'OTRO'] })
  @IsEnum(['LABORATORIO', 'IMAGEN', 'OTRO'])
  tipo!: TipoEstudio;

  @ApiProperty({ description: 'Descripción del estudio' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  descripcion!: string;

  @ApiProperty({ description: 'Fecha de realización (ISO 8601)' })
  @IsDateString()
  fecha!: string;

  @ApiPropertyOptional({ description: 'Resultado del estudio' })
  @Transform(trim)
  @IsString()
  @IsOptional()
  @MaxLength(5000)
  resultado?: string;
}
