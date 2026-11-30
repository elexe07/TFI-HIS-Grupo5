import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RegistrarAntecedenteDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsUUID()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Parentesco (ej: Padre, Madre)' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  parentesco!: string;

  @ApiProperty({ description: 'Condición médica' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  condicion!: string;
}
