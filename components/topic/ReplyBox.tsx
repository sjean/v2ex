import { useAtomValue } from 'jotai'
import { pick } from 'lodash-es'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  Keyboard,
  KeyboardEvent,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Toast from 'react-native-toast-message'

import { uiAtom } from '@/jotai/uiAtom'
import { navigation } from '@/navigation/navigationRef'
import { k } from '@/servicies'
import { isSignined } from '@/utils/authentication'
import { convertSelectedTextToBase64 } from '@/utils/convertSelectedTextToBase64'
import { BizError } from '@/utils/request'
import tw from '@/utils/tw'
import useUpdate from '@/utils/useUpdate'

import StyledButton from '../StyledButton'
import UploadImageButton from '../UploadImageButton'

export interface ReplyBoxRef {
  replyFor: (replyInfo?: ReplyInfo) => void
}

export type ReplyInfo = {
  topicId: number
  username?: string
  isAppend?: boolean
}

const cacheContent: {
  replyTopicText: string
  replyMemberText: string
  appendText: string
  topicId?: number
  replyName?: string
} = {
  replyTopicText: '',
  replyMemberText: '',
  appendText: '',
}

const ReplyBox = ({
  once,
  onSuccess,
  replyInfo,
  onCancel,
}: {
  once?: string
  onSuccess: () => void
  replyInfo: ReplyInfo
  onCancel?: () => void
}) => {
  const update = useUpdate()

  const { username, isAppend, topicId } = replyInfo
  const safeAreaInsets = useSafeAreaInsets()
  const [keyboardHeight, setKeyboardHeight] = useState(0)

  useEffect(() => {
    function updateKeyboardHeight(height: number) {
      if (Platform.OS === 'ios') {
        setKeyboardHeight(Math.max(0, height - safeAreaInsets.bottom))
      } else {
        setKeyboardHeight(height)
      }
    }

    function handleKeyboardShow(event: KeyboardEvent) {
      updateKeyboardHeight(event.endCoordinates.height)
    }

    function handleKeyboardHide() {
      setKeyboardHeight(0)
    }

    const showSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      handleKeyboardShow
    )
    const hideSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      handleKeyboardHide
    )

    return () => {
      showSubscription.remove()
      hideSubscription.remove()
    }
  }, [safeAreaInsets.bottom])

  function initContent() {
    if (cacheContent.topicId !== topicId) {
      Object.assign(cacheContent, {
        replyTopicText: '',
        replyMemberText: '',
        appendText: '',
        topicId: topicId,
        replyName: '',
      })
    }

    if (username) {
      if (username !== cacheContent.replyName) {
        Object.assign(cacheContent, {
          replyMemberText: `@${username} `,
          replyName: username,
        })
      } else if (!getContent().trim()) {
        Object.assign(cacheContent, {
          replyMemberText: `@${username} `,
        })
      }
    }
  }

  useMemo(() => {
    initContent()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function getTextKey() {
    return username
      ? 'replyMemberText'
      : isAppend
      ? 'appendText'
      : 'replyTopicText'
  }

  function setContent(text: string) {
    cacheContent[getTextKey()] = text
    update()
  }

  function getContent() {
    return cacheContent[getTextKey()] || ''
  }

  const inputRef = useRef<TextInput>(null)

  const replyMutation = k.topic.reply.useMutation()

  const appendTopicMutation = k.topic.append.useMutation()

  const { isPending, mutateAsync } = isAppend
    ? appendTopicMutation
    : replyMutation

  const selectionRef = useRef<{
    start: number
    end: number
  } | null>(null)

  const { colors, fontSize } = useAtomValue(uiAtom)

  return (
    <Fragment>
      <Pressable
        style={tw`bg-[${colors.foreground}] bg-opacity-10 absolute inset-0 z-20`}
        onPress={() => {
          if (keyboardHeight > 0) {
            Keyboard.dismiss()
            return
          }

          onCancel?.()
        }}
      />

      <View
        style={tw.style(`absolute inset-x-0 z-30`, {
          bottom: keyboardHeight,
        })}
      >
        <View
          style={tw`px-4 bg-[${colors.base100}] flex-row items-center rounded-t-[32px] overflow-hidden`}
        >
          <TextInput
            ref={inputRef}
            placeholderTextColor={colors.default}
            style={tw.style(
              {
                ...pick(tw.style(fontSize.medium), ['fontSize']),
                paddingVertical: 0,
              },
              `text-[${colors.foreground}] flex-1 py-2 px-3 h-32 pt-4 rounded-lg`
            )}
            textAlignVertical={'top'}
            multiline
            numberOfLines={3}
            placeholder={isAppend ? '发送你的附言' : '发送你的评论'}
            value={getContent()}
            onChangeText={function handleAtName(text) {
              const isDeleting = text.length < getContent().length

              if (
                !isDeleting &&
                text.match(text.length === 1 ? /(@|＠)$/ : /\s(@|＠)$/)
              ) {
                navigation.navigate('SearchReplyMember', {
                  topicId,
                  onAtNames(atNames) {
                    setContent(
                      atNames
                        ? `${text.slice(0, text.length - 1)}${atNames} `
                        : text
                    )

                    if (Platform.OS === 'android') {
                      inputRef.current?.focus()
                    }
                  },
                })
                return
              }

              const lastAtName = getContent().match(/(\s(@|＠)\w+)$/)?.[1]
              const firstAtName = getContent().match(/((@|＠)\w+)$/)?.[1]

              if (isDeleting && (lastAtName || firstAtName === getContent())) {
                if (lastAtName) {
                  setContent(text.slice(0, text.length - lastAtName.length + 1))
                } else {
                  setContent('')
                }
              } else {
                setContent(text)
              }
            }}
            autoFocus={true}
            onSelectionChange={ev => {
              selectionRef.current = ev.nativeEvent.selection
            }}
            selectionColor={colors.primary}
            autoCapitalize="none"
            keyboardAppearance={Platform.OS === 'ios' ? 'default' : undefined}
          />
        </View>

        <View
          style={tw.style(`py-2 px-4 flex-row bg-[${colors.base100}]`, {
            paddingBottom: Math.max(safeAreaInsets.bottom, 12),
          })}
        >
          <View style={tw`flex-row gap-2 mr-auto`}>
            <StyledButton
              shape="rounded"
              type="primary"
              size="small"
              onPress={() => {
                const replacedText = convertSelectedTextToBase64(
                  getContent(),
                  selectionRef.current || undefined
                )

                if (replacedText) {
                  setContent(replacedText)
                }
              }}
            >
              + Base64
            </StyledButton>

            <UploadImageButton
              shape="rounded"
              size="small"
              type="primary"
              onUploaded={url => {
                setContent(getContent() ? `${getContent()}\n${url}` : url)
              }}
            />
          </View>

          <StyledButton
            shape="rounded"
            type="primary"
            size="small"
            pressable={!!getContent().trim()}
            onPress={async () => {
              if (!isSignined()) {
                navigation.navigate('Login')
                return
              }

              if (isPending) return

              try {
                await mutateAsync({
                  once: once!,
                  topicId,
                  content: getContent().trim(),
                })

                try {
                  onSuccess()
                  setContent('')
                  inputRef.current?.blur()
                } catch (error) {
                  // empty
                }

                Toast.show({
                  type: 'success',
                  text1: '发送成功',
                })
              } catch (error) {
                Toast.show({
                  type: 'error',
                  text1: error instanceof BizError ? error.message : '发送失败',
                })
              }
            }}
          >
            {isPending ? '发送中' : '发送'}
          </StyledButton>
        </View>
      </View>
    </Fragment>
  )
}

export default ReplyBox
