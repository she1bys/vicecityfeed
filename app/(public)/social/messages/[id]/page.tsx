import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ChatScreen } from "@/components/messages/ChatScreen";
import { getConversation } from "@/lib/messages";
import { getCurrentProfile, getCurrentUser } from "@/lib/profiles";

export const metadata: Metadata = { title: "Conversation", robots: { index: false, follow: false } };

type ConversationPageProps = { params: Promise<{ id: string }> };

export default async function ConversationPage({ params }: ConversationPageProps) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  if (!user) redirect(`/login/?next=${encodeURIComponent(`/social/messages/${id}/`)}`);
  // Your profile and the conversation load together (the user id is known
  // without a round trip, from the verified session token).
  const [profile, conversation] = await Promise.all([getCurrentProfile(), getConversation(id, user.id)]);
  if (!profile) redirect(`/login/?next=${encodeURIComponent(`/social/messages/${id}/`)}`);
  if (!conversation) notFound();

  return (
    <main id="main" className="chat-main mx-auto flex w-full max-w-2xl flex-col md:border-x md:border-white/10">
      <ChatScreen
        conversationId={conversation.id}
        viewer={{ id: profile.id, handle: profile.handle, displayName: profile.displayName, avatarUrl: profile.avatarUrl }}
        other={conversation.other}
        messages={conversation.messages}
        otherLastReadAt={conversation.otherLastReadAt}
        signedAt={conversation.signedAt}
        viewerLastReadAt={conversation.viewerLastReadAt}
        hasMore={conversation.hasMore}
        muted={conversation.muted}
        iBlocked={conversation.iBlocked}
        blockedMe={conversation.blockedMe}
      />
    </main>
  );
}
