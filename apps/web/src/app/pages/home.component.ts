import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AVATARS, validNickname, SECRET_TRAP_COUNT } from '@mots-mines/shared';
import { PreferencesService } from '../core/preferences.service';
import { GameClient } from '../core/game-client.service';
@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  readonly prefs = inject(PreferencesService);
  readonly game = inject(GameClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly avatars = AVATARS;
  readonly trapCount = SECRET_TRAP_COUNT;
  selectedAvatar = computed(() => this.prefs.value().avatar);
  get nickname(): string {
    return this.prefs.value().nickname;
  }
  set nickname(value: string) {
    this.prefs.update({ nickname: value });
  }
  code = this.route.snapshot.queryParamMap.get('salon') ?? '';
  joining = signal(Boolean(this.code));
  formError = signal('');
  async enter(): Promise<void> {
    this.formError.set('');
    if (!validNickname(this.nickname)) {
      this.formError.set('Choisis un pseudo de 2 à 20 lettres ou chiffres.');
      return;
    }
    if (this.joining() && !/^[A-Z2-9]{6}$/i.test(this.code.trim())) {
      this.formError.set('Le code du salon contient 6 caractères.');
      return;
    }
    this.prefs.update({ nickname: this.nickname.trim(), avatar: this.selectedAvatar() });
    const code = await this.game.enter(
      { nickname: this.nickname, avatar: this.selectedAvatar() },
      this.joining() ? this.code : undefined,
    );
    if (code) await this.router.navigate(['/salon', code]);
  }
}
