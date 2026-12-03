import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { solicitanteDe } from '../../../building-blocks/application';
import {
  PERMISOS,
  RequierePermiso,
  UsuarioActual,
  type UsuarioAutenticado,
} from '../../iam/public';
import { DarDeAltaCommand } from '../application/dar-de-alta/dar-de-alta.command';
import { DarDeAltaHandler } from '../application/dar-de-alta/dar-de-alta.handler';
import type { InternacionDto } from '../application/internacion.dto';
import { InternarPacienteCommand } from '../application/internar-paciente/internar-paciente.command';
import { InternarPacienteHandler } from '../application/internar-paciente/internar-paciente.handler';
import { ListarInternacionesHandler } from '../application/listar-internaciones/listar-internaciones.handler';
import { ListarInternacionesQuery } from '../application/listar-internaciones/listar-internaciones.query';
import { DarDeAltaDto } from './dto/dar-de-alta.dto';
import { InternarPacienteDto } from './dto/internar-paciente.dto';

@ApiTags('internaciones')
@ApiBearerAuth()
@Controller('internaciones')
export class InternacionesController {
  constructor(
    private readonly internarPaciente: InternarPacienteHandler,
    private readonly darDeAlta: DarDeAltaHandler,
    private readonly listarInternaciones: ListarInternacionesHandler,
  ) {}

  @Get()
  @RequierePermiso(PERMISOS.INTERNACIONES_GESTIONAR)
  @ApiOperation({ summary: 'Listar internaciones (un médico solo ve las suyas)' })
  @ApiOkResponse({ description: 'Lista de internaciones' })
  listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Query('estado') estado?: string,
  ): Promise<InternacionDto[]> {
    return this.listarInternaciones.ejecutar(
      new ListarInternacionesQuery(estado, solicitanteDe(usuario)),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequierePermiso(PERMISOS.INTERNACIONES_GESTIONAR)
  @ApiOperation({ summary: 'Internar un paciente en una cama libre' })
  @ApiCreatedResponse({ description: 'Internación creada exitosamente' })
  @ApiNotFoundResponse({ description: 'CAMA_NO_ENCONTRADA' })
  @ApiConflictResponse({ description: 'CAMA_NO_LIBRE o PACIENTE_YA_INTERNADO' })
  @ApiForbiddenResponse({
    description:
      'Requiere permiso internaciones:gestionar. INTERNACION_A_OTRO_MEDICO si un médico interna a nombre de otro',
  })
  internar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: InternarPacienteDto,
  ): Promise<InternacionDto> {
    return this.internarPaciente.ejecutar(
      new InternarPacienteCommand({
        pacienteId: dto.pacienteId,
        camaId: dto.camaId,
        medicoId: dto.medicoId,
        motivo: dto.motivo,
        ingresoEn: dto.ingresoEn ? new Date(dto.ingresoEn) : undefined,
        solicitante: solicitanteDe(usuario),
      }),
    );
  }

  @Post(':id/alta')
  @HttpCode(HttpStatus.OK)
  @RequierePermiso(PERMISOS.INTERNACIONES_GESTIONAR)
  @ApiOperation({ summary: 'Dar de alta una internación activa' })
  @ApiOkResponse({ description: 'Internación dada de alta y cama liberada a limpieza' })
  @ApiNotFoundResponse({ description: 'INTERNACION_NO_ENCONTRADA o CAMA_NO_ENCONTRADA' })
  @ApiConflictResponse({ description: 'INTERNACION_YA_FINALIZADA' })
  @ApiForbiddenResponse({
    description:
      'Requiere permiso internaciones:gestionar. ALTA_DE_INTERNACION_AJENA si un médico da de alta una internación de otro',
  })
  alta(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DarDeAltaDto,
  ): Promise<InternacionDto> {
    return this.darDeAlta.ejecutar(
      new DarDeAltaCommand({
        internacionId: id,
        egresoEn: dto.egresoEn ? new Date(dto.egresoEn) : undefined,
        solicitante: solicitanteDe(usuario),
      }),
    );
  }
}
