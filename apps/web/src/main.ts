import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/app.component';
import { HomeComponent } from './app/pages/home.component';
import { RoomComponent } from './app/pages/room.component';
bootstrapApplication(AppComponent, {
  providers: [
    provideRouter([
      { path: '', component: HomeComponent },
      { path: 'salon/:code', component: RoomComponent, data: { gameLayout: true } },
      { path: '**', redirectTo: '' },
    ]),
  ],
}).catch(() => {
  document.body.textContent = 'Impossible de démarrer Mots Minés. Recharge cette page.';
});
