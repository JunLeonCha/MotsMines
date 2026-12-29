import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { PreferencesService } from './core/preferences.service';
import { GameClient } from './core/game-client.service';
import { SECRET_TRAP_COUNT } from '@mots-mines/shared';
@Component({
  selector: 'mm-root',
  standalone: true,
  imports: [RouterLink, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly trapCount = SECRET_TRAP_COUNT;
  readonly prefs = inject(PreferencesService);
  readonly game = inject(GameClient);
}
