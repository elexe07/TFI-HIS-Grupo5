import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CrearPrescripcionDto {
  @ApiPropertyOptional({ description: 'ID de historia (opcional/ignorado)' })
  @IsString()
  @IsOptional()
  historiaId?: string;

  @ApiProperty({ description: 'Nombre del medicamento' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  medicamento!: string;

  @ApiProperty({ description: 'Dosis (ej. 500 mg)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  dosis!: string;

  @ApiProperty({ description: 'Frecuencia en horas (ej. 8)' })
  @IsInt()
  @Min(1)
  @Max(32767)
  frecuenciaHoras!: number;

  @ApiProperty({ description: 'Duración en días (ej. 7)' })
  @IsInt()
  @Min(1)
  @Max(32767)
  duracionDias!: number;

  @ApiPropertyOptional({ description: 'ID de evolución que la originó' })
  @IsUUID()
  @IsOptional()
  evolucionId?: string;

  @ApiPropertyOptional({ description: 'ID de internación' })
  @IsUUID()
  @IsOptional()
  internacionId?: string;
}
