import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ValidarCoberturaDto {
  @ApiProperty({ description: 'ID del paciente', example: 'd3b07384-d113-4a11-b011-884279fc7341' })
  @IsUUID()
  pacienteId!: string;

  @ApiProperty({
    description: 'Código de la obra social (ej: OSDE, PAMI, PARTICULAR)',
    example: 'OSDE',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  codigoObraSocial!: string;

  @ApiProperty({ description: 'Número de carnet o afiliado', example: '123456789' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  numeroAfiliado!: string;

  @ApiPropertyOptional({
    description: 'ID de la cuenta a la que aplicar la cobertura si es aprobada',
  })
  @IsOptional()
  @IsUUID()
  cuentaId?: string;
}
