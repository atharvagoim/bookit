import { ChatWindow } from '../features/support/ChatWindow';
import { useAssistantChat } from '../features/support/useAssistantChat';

export function SupportPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-3xl font-extrabold">Help</h1>
      <ChatWindow chat={useAssistantChat()} />
    </div>
  );
}
