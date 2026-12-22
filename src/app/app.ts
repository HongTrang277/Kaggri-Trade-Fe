import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastContainerComponent } from './shared/components/toast/toast-container.component';
import { AssistantComponent } from './shared/components/assistant/assistant.component';

@Component({
  imports: [RouterOutlet, ToastContainerComponent, AssistantComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('fe');
}
