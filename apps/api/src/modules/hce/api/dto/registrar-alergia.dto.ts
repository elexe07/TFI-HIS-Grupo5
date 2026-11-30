import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { SeveridadAlergia } from '../../domain/alergia';

export class RegistrarAlergiaDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsUUID()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Sustancia o medicamento alérgeno' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  sustancia!: string;

  @ApiProperty({ description: 'Severidad', enum: ['LEVE', 'MODERADA', 'GRAVE'] })
  @IsEnum(['LEVE', 'MODERADA', 'GRAVE'])
  severidad!: SeveridadAlergia;
}
