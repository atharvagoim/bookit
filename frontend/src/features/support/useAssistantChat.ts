import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type AssistantReply, type ChatTurn } from '../../api/endpoints';

/** How much of the chat goes with a follow-up question. The server accepts up to eight turns. */
const REMEMBERED = 6;

interface Exchange {
  question: string;
  reply: AssistantReply;
}

const asHistory = (chat: Exchange[]): ChatTurn[] =>
  chat
    .flatMap(({ question, reply }): ChatTurn[] => [
      { role: 'user', text: question },
      { role: 'assistant', text: reply.answer.slice(0, 2000) },
    ])
    .slice(-REMEMBERED);

/** The conversation. Held by the caller so it outlives a closed panel. */
export function useAssistantChat() {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const asking = useMutation({ mutationFn: api.askAssistant });

  function ask(text: string) {
    const question = text.trim();
    if (asking.isPending) return;
    if (question.length < 2) {
      setProblem('Type a question first, for example “Can I cancel my booking?”.');
      return;
    }
    setProblem(null);
    asking.mutate(
      { question, history: asHistory(exchanges) },
      {
        // Given here rather than above, as these are dropped when the chat is cleared.
        onSuccess: (reply) => {
          setExchanges((before) => [...before, { question, reply }]);
          // Cleared only on success, so a failed question is not lost.
          setDraft('');
        },
      },
    );
  }

  function clear() {
    setExchanges([]);
    setDraft('');
    setProblem(null);
    // Also forgets an answer still on its way, so it cannot land in the new chat.
    asking.reset();
  }

  return { exchanges, draft, setDraft, problem, asking, ask, clear };
}
