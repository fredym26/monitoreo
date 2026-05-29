import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class MonitoreoBackService {

  private readonly analizarUrl = `${environment.apiUrl}api/monitoreo/analizar`;

  constructor(private http: HttpClient) {}

  guardarImagen(imagen: File, texto: string, idUsuario: string, idProceso: string): Observable<any> {
    const formData = new FormData();
    formData.append('imagen', imagen, imagen.name);
    formData.append('texto', texto);
    formData.append('idUsuario', idUsuario);
    formData.append('idProceso', idProceso);
    return this.http.post(this.analizarUrl, formData);
  }

}
