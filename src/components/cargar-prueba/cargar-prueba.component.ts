import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NgFor, NgIf } from '@angular/common';
import { MonitoreoBackService } from '../../services/MonitoreoBack.service';

/**
 * Modelo de una opción de respuesta en la prueba.
 */
interface Opcion {
  /** Texto visible de la opción. */
  texto: string;
  /** Indica si el candidato ha seleccionado esta opción. */
  seleccionada: boolean;
}

@Component({
  selector: 'app-cargar-prueba',
  standalone: true,
  imports: [ FormsModule, NgFor, NgIf],
  templateUrl: './cargar-prueba.component.html',
  styleUrls: ['./cargar-prueba.component.css']
})
/**
 * Componente principal de evaluación con monitoreo activo.
 *
 * Responsabilidades:
 * - Mostrar un modal de consentimiento y solicitar permisos de cámara y
 *   captura de pantalla antes de iniciar la prueba.
 * - Validar que el candidato comparta exclusivamente la pantalla completa
 *   (no una ventana ni una pestaña del navegador).
 * - Abrir dos carpetas locales mediante la File System Access API:
 *     · Una para guardar capturas de pantalla.
 *     · Otra para guardar fotos de la cámara.
 * - Capturar automáticamente pantalla y cámara cada 60 segundos y
 *   almacenar las imágenes en las carpetas seleccionadas.
 * - Presentar la prueba de opción múltiple y gestionar el envío de respuestas.
 * - Liberar todos los MediaStreams e intervalos al destruirse el componente.
 *
 * Compatibilidad: Chrome 107+ / Edge 107+ (requiere File System Access API
 * e ImageCapture API, no disponibles en Firefox ni Safari).
 */
export class CargarPruebaComponent implements OnInit, OnDestroy {

  /**
   * @param cdr Servicio de detección de cambios. Se usa para forzar la
   * actualización de la vista después de que las Promises de mediaDevices
   * resuelven fuera de la NgZone de Angular.
   */
  constructor(
    private cdr: ChangeDetectorRef,
    private monitoreoService: MonitoreoBackService
  ) {}

  // ─── Estado del modal de permisos ──────────────────────────────────────────

  /** Controla la visibilidad del modal de permisos. Inicia en true. */
  mostrarModal = true;

  /** True mientras se están solicitando los permisos al navegador. */
  cargandoPermisos = false;

  /** Mensaje de error mostrado dentro del modal. Vacío si no hay error. */
  errorPermisos = '';

  // ─── Handles de carpetas y streams (monitoreo) ─────────────────────────────

  /** Stream activo de captura de pantalla (getDisplayMedia). */
  private displayStream: MediaStream | null = null;

  /** Referencia al intervalo que dispara capturarPantalla() cada 60 s. */
  private capturaInterval: ReturnType<typeof setInterval> | null = null;

  /** Stream activo de la cámara frontal (getUserMedia). */
  private cameraStream: MediaStream | null = null;

  /** Referencia al intervalo que dispara capturarCamara() cada 60 s. */
  private camaraInterval: ReturnType<typeof setInterval> | null = null;

  // ─── Identificadores de sesión ────────────────────────────────────────────

  /** Identificador del proceso/prueba en curso. */
  idProceso = 'Proceso 1';

  /** Identificador del usuario evaluado. */
  idUsuario = 'Mainsoft';

  // ─── Datos de la prueba ─────────────────────────────────────────────────────

  /** Enunciado de la pregunta presentada al candidato. */
  pregunta = '¿Cuáles de las siguientes son características propias de Angular?';

  /** Lista de opciones de respuesta disponibles para la pregunta. */
  opciones: Opcion[] = [
    { texto: 'Está basado en componentes', seleccionada: false },
    { texto: 'Utiliza TypeScript como lenguaje principal', seleccionada: false },
    { texto: 'Incluye un sistema de inyección de dependencias', seleccionada: false },
    { texto: 'Usa JSX para definir plantillas', seleccionada: false },
    { texto: 'Cuenta con un CLI oficial (Angular CLI)', seleccionada: false },
    { texto: 'Requiere obligatoriamente Redux para el estado', seleccionada: false },
  ];

  /** True después de que el candidato envía sus respuestas. */
  enviado = false;

  /** Textos de las opciones marcadas al momento del envío. */
  seleccionadas: string[] = [];

  // ─── Ciclo de vida ──────────────────────────────────────────────────────────

  /** Garantiza que el modal de permisos esté visible al inicializar. */
  ngOnInit(): void {
    this.mostrarModal = true;
  }

  /**
   * Libera todos los recursos al destruir el componente.
   * Cancela los intervalos de captura y detiene los MediaStreams activos
   * para evitar que la cámara y el indicador de compartir pantalla
   * permanezcan activos tras la navegación o recarga.
   */
  ngOnDestroy(): void {
    if (this.capturaInterval) clearInterval(this.capturaInterval);
    if (this.camaraInterval) clearInterval(this.camaraInterval);
    if (this.displayStream) this.displayStream.getTracks().forEach(t => t.stop());
    if (this.cameraStream) this.cameraStream.getTracks().forEach(t => t.stop());
  }

  // ─── Gestión de permisos ────────────────────────────────────────────────────

  /**
   * Solicita los permisos de cámara y captura de pantalla, valida la
   * superficie compartida, abre los selectores de carpeta y arranca el
   * monitoreo periódico.
   *
   * Flujo:
   * 1. Solicita cámara (getUserMedia) y pantalla (getDisplayMedia) en paralelo.
   * 2. Valida que el candidato haya compartido el monitor completo
   *    (displaySurface === 'monitor'). Si no, detiene los streams y muestra error.
   * 3. Abre dos selectores de carpeta: uno para capturas de pantalla y otro
   *    para fotos de cámara.
   * 4. Inicia setInterval de 60 000 ms para cada tipo de captura.
   * 5. Cierra el modal y fuerza la detección de cambios con cdr.detectChanges(),
   *    necesario porque las Promises de mediaDevices resuelven fuera de NgZone.
   */
  async aceptarPermisos(): Promise<void> {
    this.cargandoPermisos = true;
    this.errorPermisos = '';
    try {
      const [cameraStream, displayStream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: true }),
        (navigator.mediaDevices as any).getDisplayMedia({
          video: { displaySurface: 'monitor' },
          selfBrowserSurface: 'exclude',   // Oculta la pestaña actual (Chrome 107+)
          surfaceSwitching: 'exclude',     // Deshabilita cambio de superficie en curso
          preferCurrentTab: false          // Descarta la pestaña actual como opción
        })
      ]);

      // Validar que se haya compartido la pantalla completa
      const displaySurface = displayStream.getVideoTracks()[0]?.getSettings().displaySurface;
      if (displaySurface && displaySurface !== 'monitor') {
        cameraStream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
        displayStream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
        this.errorPermisos = 'Debes compartir toda la pantalla (no una ventana ni una pestaña) para continuar.';
        return;
      }

      this.displayStream = displayStream;
      this.cameraStream = cameraStream;
      // Detectar cuando el usuario deja de compartir pantalla
      displayStream.getVideoTracks()[0].onended = () => this.onStreamDetenido('pantalla');
      // Detectar cuando la cámara se interrumpe
      cameraStream.getVideoTracks()[0].onended = () => this.onStreamDetenido('camara');
      // Iniciar capturas periódicas cada 60 segundos
      this.capturaInterval = setInterval(() => this.capturarPantalla(), 60_000);
      this.camaraInterval = setInterval(() => this.capturarCamara(), 60_000);

      this.mostrarModal = false;
      // Forzar actualización de la vista: las Promises de mediaDevices
      // se resuelven fuera de NgZone, por lo que Angular no detecta el
      // cambio automáticamente sin esta llamada.
      this.cdr.detectChanges();
    } catch (err) {
      this.errorPermisos = 'No se pudieron obtener los permisos necesarios. Por favor, permite el acceso a la cámara y captura de pantalla para continuar.';
    } finally {
      this.cargandoPermisos = false;
    }
  }

  /**
   * Muestra un mensaje de error indicando que los permisos son obligatorios.
   * El modal permanece visible; el candidato no puede continuar sin aceptar.
   */
  rechazarPermisos(): void {
    this.errorPermisos = 'Debes aceptar los permisos para poder realizar la prueba.';
  }

  /**
   * Se ejecuta cuando el usuario detiene voluntariamente el stream de pantalla
   * o cámara. Cancela el intervalo correspondiente y muestra una alerta visible
   * en la prueba. Fuerza detección de cambios porque onended corre fuera de NgZone.
   */
  private onStreamDetenido(tipo: 'pantalla' | 'camara'): void {
    // Detener ambos intervalos y streams
    if (this.capturaInterval) { clearInterval(this.capturaInterval); this.capturaInterval = null; }
    if (this.camaraInterval)  { clearInterval(this.camaraInterval);  this.camaraInterval  = null; }
    if (this.displayStream)   { this.displayStream.getTracks().forEach(t => t.stop()); this.displayStream = null; }
    if (this.cameraStream)    { this.cameraStream.getTracks().forEach(t => t.stop());  this.cameraStream  = null; }

    this.errorPermisos = tipo === 'pantalla'
      ? '⚠️ Dejaste de compartir la pantalla. Debes volver a aceptar los permisos para continuar la prueba.'
      : '⚠️ La cámara se ha desconectado. Debes volver a aceptar los permisos para continuar la prueba.';
    this.mostrarModal = true;
    this.cdr.detectChanges();
  }

  // ─── Captura de evidencias ──────────────────────────────────────────────────

  /**
   * Captura un frame del stream de pantalla y lo guarda como PNG en la
   * carpeta seleccionada (dirHandle).
   *
   * Proceso:
   * - Usa ImageCapture.grabFrame() para obtener un ImageBitmap del stream.
   * - Renderiza el bitmap en un <canvas> temporal.
   * - Exporta el canvas como Blob PNG con canvas.toBlob().
   * - Escribe el archivo usando la File System Access API.
   *
   * Nombre del archivo: idUsuario_idPrueba_DD-MM-YYYY_HH-MM-SS.png
   * Zona horaria: America/Bogota (UTC-5).
   */
  private async capturarPantalla(): Promise<void> {
    if (!this.displayStream) return;
    const track = this.displayStream.getVideoTracks()[0];
    if (!track || track.readyState === 'ended') return;

    try {
      const imageCapture = new (window as any).ImageCapture(track);
      const bitmap: ImageBitmap = await imageCapture.grabFrame();
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);

      await new Promise<void>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (!blob) { reject(new Error('blob vacío')); return; }
          const archivo = new File([blob], `${this.generarNombreArchivo()}.png`, { type: 'image/png' });
          this.monitoreoService.guardarImagen(archivo, 'Captura', this.idUsuario, this.idProceso).subscribe({
            next: () => resolve(),
            error: (e) => reject(e)
          });
        }, 'image/png');
      });
    } catch (e) {
      console.error('Error capturando pantalla:', e);
    }
  }

  /**
   * Toma una foto desde la cámara y la guarda como PNG en la carpeta
   * seleccionada (camDirHandle).
   *
   * Proceso:
   * - Usa ImageCapture.takePhoto() que retorna directamente un Blob.
   *   IMPORTANTE: a diferencia de grabFrame(), takePhoto() NO retorna
   *   ImageBitmap. No se debe pasar a canvas.drawImage() o se producirá
   *   un TypeError en tiempo de ejecución.
   * - Escribe el Blob directamente usando la File System Access API.
   *
   * Nombre del archivo: idUsuario_idPrueba_DD-MM-YYYY_HH-MM-SS.png
   * Zona horaria: America/Bogota (UTC-5).
   */
  private async capturarCamara(): Promise<void> {
    if (!this.cameraStream) return;
    const track = this.cameraStream.getVideoTracks()[0];
    if (!track || track.readyState === 'ended') return;

    try {
      const imageCapture = new (window as any).ImageCapture(track);
      const blob: Blob = await imageCapture.takePhoto();
      const archivo = new File([blob], `${this.generarNombreArchivo()}.png`, { type: 'image/png' });
      this.monitoreoService.guardarImagen(archivo, 'Foto', this.idUsuario, this.idProceso).subscribe({
        error: (e) => console.error('Error enviando foto de cámara:', e)
      });
    } catch (e) {
      console.error('Error capturando cámara:', e);
    }
  }

  // ─── Utilidades ────────────────────────────────────────────────────────────

  /**
   * Genera el nombre del archivo en formato:
   * idProceso_idUsuario_DD/MM/AAAA HH:MM:SS
   * Zona horaria: America/Bogota (UTC-5).
   */
  private generarNombreArchivo(): string {
    const ahora = new Date();
    const partes = new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(ahora)
      .reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {} as Record<string, string>);
    const fecha = `${partes['day']}_${partes['month']}_${partes['year']}`;
    const hora  = `${partes['hour']}_${partes['minute']}_${partes['second']}`;
    return `${this.idProceso}_${this.idUsuario}_${fecha} ${hora}`;
  }

  // ─── Lógica de la prueba ────────────────────────────────────────────────────

  /**
   * True si al menos una opción está seleccionada.
   * Usado para habilitar/deshabilitar el botón de envío.
   */
  get haySeleccion(): boolean {
    return this.opciones.some(o => o.seleccionada);
  }

  /**
   * Registra las opciones seleccionadas y marca la prueba como enviada,
   * lo que muestra el bloque de resultados en la vista.
   */
  enviar(): void {
    this.seleccionadas = this.opciones
      .filter(o => o.seleccionada)
      .map(o => o.texto);
    this.enviado = true;
  }

  /**
   * Restablece todas las selecciones y el estado de envío,
   * permitiendo al candidato responder nuevamente.
   */
  reiniciar(): void {
    this.opciones.forEach(o => (o.seleccionada = false));
    this.seleccionadas = [];
    this.enviado = false;
  }

}
