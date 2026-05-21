import { Routes } from '@angular/router';
import { CargarPruebaComponent } from '../components/cargar-prueba/cargar-prueba.component';
import { HomeComponent } from '../components/home/home.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'iniciar-prueba', component: CargarPruebaComponent },
  { path: '**', redirectTo: '' }
  
];
